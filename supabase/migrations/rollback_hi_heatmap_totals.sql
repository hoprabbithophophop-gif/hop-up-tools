-- 戻し方: 20261228120000_hi_heatmap_totals.sql を取り消して、盛り上がり表を前の読み方（色ごとの表を足し直す）に戻す。
-- 遊んだ人の記録（hi_sessions）・一覧（hi_session_agg）・色ごとの表（hi_heatmap_counts）には触らない。
-- この3つは切り替えの前も後も同じ中身で動き続けているので、戻した後に作り直しは要らない。
-- ずれが残ったまま戻らないように、最初に全部を照らして直す。
-- 盛り上がり表の読み方だけを戻せば済む時は、軽いほうの rollback_hi_heatmap_read_only.sql を使う。

select cron.unschedule(jobid) from cron.job where jobname in ('hi-agg-repair', 'hi-agg-check');

-- 直す物は先に直しておく（下で保存を待たせる時間を短くする）
select public.hi_agg_repair(true);

begin;
set local lock_timeout = '5s';

-- 戻している間だけ新しい保存を待たせる（切り替わりの間の挙手を数えもらさない）
lock table public.hi_sessions in share row exclusive mode;
select public.hi_agg_repair(true);

create or replace function public.hi_heatmap(p_video_id text, p_bin_count integer default 256, p_event_key text default null)
returns table(bins integer[], total_sessions integer, total_taps bigint, bin_seconds double precision)
language sql stable set search_path to 'public' as $$
  with src as (
    -- 目盛りの真ん中の時刻で代表させる（端にするより従来の形に近い: 実測でずれが約半分）
    select (bucket20::double precision + 0.5) / 20.0 as t, sum(cnt)::bigint as cnt
      from hi_heatmap_counts
     where video_id = p_video_id and event_key = coalesce(p_event_key, '')
     group by bucket20
  ),
  tot as (select coalesce(sum(cnt), 0)::bigint as n from src),
  cum as (select t, sum(cnt) over (order by t) as c from src),
  span as (
    select greatest(
      coalesce(ceil((select min(t) from cum where c >= 0.999 * (select n from tot))), 256),
      1
    )::double precision as v_end
  ),
  binned as (
    select least(p_bin_count, greatest(1, width_bucket(t, 0, (select v_end from span), p_bin_count))) as b, cnt
      from src
  )
  select
    (select array_agg(coalesce(c.s, 0) order by g.b)
       from generate_series(1, p_bin_count) g(b)
       left join (select b, sum(cnt)::int as s from binned group by b) c on c.b = g.b
    ) as bins,
    (select count(*)::int from hi_session_agg
      where video_id = p_video_id and special_event_key is not distinct from p_event_key) as total_sessions,
    (select n from tot) as total_taps,
    ((select v_end from span) / p_bin_count) as bin_seconds;
$$;

create or replace function public.hi_session_agg_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_key text;
begin
  if tg_op in ('DELETE', 'UPDATE') then
    v_key := coalesce(old.special_event_key, '');
    update hi_heatmap_counts c
       set cnt = c.cnt - d.n
      from (select floor(t * 20)::int as b, count(*)::int as n
              from unnest(old.timestamps) t
             where t >= 0 and t <= 600
             group by 1) d
     where c.video_id = old.video_id and c.event_key = v_key and c.member_id = old.member_id and c.bucket20 = d.b;
    delete from hi_heatmap_counts where video_id = old.video_id and event_key = v_key and member_id = old.member_id and cnt <= 0;
    delete from hi_session_agg where session_id = old.id;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    v_key := coalesce(new.special_event_key, '');
    insert into hi_session_agg
      (session_id, video_id, session_hash, member_id, played_date,
       bucket_indices, bucket_indices_20, special_mode, special_event_key, hi_count)
    select new.id, new.video_id, hashtext(new.id::text), new.member_id, new.created_at::date,
           array_agg(floor(t * 10)::int order by t),
           array_agg(floor(t * 20)::int order by t),
           new.special_mode, new.special_event_key, count(*)::int
      from unnest(new.timestamps) t
     where t >= 0 and t <= 600
    having count(*) > 0
    on conflict (session_id) do update
      set video_id = excluded.video_id, session_hash = excluded.session_hash,
          member_id = excluded.member_id, played_date = excluded.played_date,
          bucket_indices = excluded.bucket_indices, bucket_indices_20 = excluded.bucket_indices_20,
          special_mode = excluded.special_mode, special_event_key = excluded.special_event_key,
          hi_count = excluded.hi_count;

    insert into hi_heatmap_counts (video_id, event_key, member_id, bucket20, cnt)
    select new.video_id, v_key, new.member_id, floor(t * 20)::int, count(*)::int
      from unnest(new.timestamps) t
     where t >= 0 and t <= 600
     group by 4
    on conflict (video_id, event_key, member_id, bucket20) do update
      set cnt = hi_heatmap_counts.cnt + excluded.cnt;
  end if;
  return null;
exception when others then
  raise warning 'hi_session_agg_sync failed (%): %', tg_op, sqlerrm;
  return null;
end $$;
alter function public.hi_session_agg_sync() reset lock_timeout;

create or replace function public.hi_session_agg_rebuild() returns table(sessions bigint, buckets bigint)
language plpgsql security definer set search_path = public as $$
begin
  -- 作り直している数秒間だけ新しい保存を待たせる（同じ行を二重に入れて失敗するのを防ぐ）
  lock table public.hi_sessions in exclusive mode;
  delete from hi_session_agg;
  delete from hi_heatmap_counts;

  insert into hi_session_agg
    (session_id, video_id, session_hash, member_id, played_date,
     bucket_indices, bucket_indices_20, special_mode, special_event_key, hi_count)
  select s.id, s.video_id, hashtext(s.id::text), s.member_id, s.created_at::date,
         array_agg(floor(t.t * 10)::int order by t.t),
         array_agg(floor(t.t * 20)::int order by t.t),
         s.special_mode, s.special_event_key, count(*)::int
    from hi_sessions s, lateral unnest(s.timestamps) t(t)
   where t.t >= 0 and t.t <= 600
   group by s.id;

  insert into hi_heatmap_counts (video_id, event_key, member_id, bucket20, cnt)
  select s.video_id, coalesce(s.special_event_key, ''), s.member_id, floor(t.t * 20)::int, count(*)::int
    from hi_sessions s, lateral unnest(s.timestamps) t(t)
   where t.t >= 0 and t.t <= 600
   group by 1, 2, 3, 4;

  return query select (select count(*) from hi_session_agg), (select count(*) from hi_heatmap_counts);
end $$;

-- 合計の表は必ず一緒に消す。残すと中身が止まったままになり、一覧の写し（/api/hi-sessions）が
-- 「変わっていない」と思い込んで、新しい挙手を出さなくなる。無ければ、写しは時間で作り直す動きに切り替わる。
-- （消すのは作り置きの合計だけ。元の記録からいつでも作れる）
drop function public.hi_agg_repair(boolean);
drop function public.hi_agg_rebuild_key(text, text);
drop function public.hi_heatmap_totals_apply(text, text, double precision[], integer);
drop function public.hi_agg_lock(text, text);
drop table public.hi_heatmap_totals;
drop table public.hi_agg_failures;

commit;
