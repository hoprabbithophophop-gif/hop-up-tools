-- ハイ！テンションの盛り上がり表（hi_heatmap）を軽くする: 合計だけの表を作り置きして、そこから返す。
--
-- 前: 開くたびに、色（メンバー）ごとに分かれた hi_heatmap_counts を全部読んで足し直していた（多い映像で約4万9千行）。
-- 後: 映像×回ごとに「足し終わった1行」を持ち、挙手の保存・変更・削除と同じ処理の中で足し引きする。
-- 返る数字（bins・total_sessions・total_taps・bin_seconds）は前と同じ。遊んだ人の記録（hi_sessions）は読むだけ。
--
-- 1つの処理としてまとめて流す（途中で失敗したら全部なかったことになる）。
-- 戻し方: rollback_hi_heatmap_totals.sql

begin;

set local lock_timeout = '5s';

-- 写している間だけ新しい保存を待たせる（写しと足し込みの間にすき間を作らない）。読むのは止めない。
lock table public.hi_sessions in share row exclusive mode;

-- ── 合計だけの表。1行 = 映像×回 ──
create table public.hi_heatmap_totals (
  video_id   text not null,
  event_key  text not null default '',   -- '' = 通常練習（special_event_key が null の回）
  sessions   integer not null,           -- その回の人数（1回以上手を挙げた記録の数）
  taps       bigint not null,            -- 手の合計
  buckets    integer[] not null,         -- 手があった目盛り（0.05秒刻み）。小さい順
  counts     integer[] not null,         -- 目盛りごとの手の数。buckets と同じ並び
  rev        uuid not null default gen_random_uuid(),  -- 変わるたびに変わる印。一覧の写し（/api/hi-sessions）が見る。外から読めるので時刻は置かない
  primary key (video_id, event_key)
);
alter table public.hi_heatmap_totals enable row level security;
create policy hi_heatmap_totals_select_public on public.hi_heatmap_totals for select to public using (true);
revoke all on public.hi_heatmap_totals from anon, authenticated;
grant select on public.hi_heatmap_totals to anon, authenticated;
grant all on public.hi_heatmap_totals to service_role;

-- ── 足し込みに失敗した時の控え。hi_agg_repair() がここを見て、その映像×回だけ作り直す ──
create table public.hi_agg_failures (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  video_id    text not null,
  event_key   text not null default '',
  op          text not null,
  message     text not null,
  repaired_at timestamptz
);
alter table public.hi_agg_failures enable row level security;   -- 外からは読めも書けもしない（通り道を作らない）
revoke all on public.hi_agg_failures from anon, authenticated;
create index hi_agg_failures_open_idx on public.hi_agg_failures (id) where repaired_at is null;

-- ── 同じ映像×回の足し引きを1件ずつ順番にする鍵 ──
create function public.hi_agg_lock(p_video_id text, p_event_key text) returns void
language sql volatile set search_path = public as $$
  select pg_advisory_xact_lock(hashtextextended('hi_agg|' || p_video_id || '|' || p_event_key, 0));
$$;
revoke all on function public.hi_agg_lock(text, text) from public, anon, authenticated;

-- ── 1件ぶんを合計に足す（p_sign = 1）・引く（p_sign = -1）。先に hi_agg_lock を取ってから呼ぶ ──
create function public.hi_heatmap_totals_apply(p_video_id text, p_event_key text, p_timestamps double precision[], p_sign integer)
returns void language plpgsql volatile set search_path = public as $$
declare
  v_taps integer;
  v_row  hi_heatmap_totals;
begin
  select count(*)::int into v_taps from unnest(p_timestamps) t where t >= 0 and t <= 600;
  if v_taps = 0 then return; end if;   -- 数える手が1つも無い記録は、人数にも入れない（前と同じ）

  select * into v_row from hi_heatmap_totals where video_id = p_video_id and event_key = p_event_key;

  with merged as (
    select b, sum(n)::int as n
      from (select u.b, u.n from unnest(v_row.buckets, v_row.counts) u(b, n)
            union all
            select floor(t * 20)::int, p_sign from unnest(p_timestamps) t where t >= 0 and t <= 600) x
     group by b
  )
  select coalesce(array_agg(b order by b) filter (where n <> 0), '{}'),
         coalesce(array_agg(n order by b) filter (where n <> 0), '{}')
    into v_row.buckets, v_row.counts
    from merged;

  v_row.sessions := coalesce(v_row.sessions, 0) + p_sign;
  v_row.taps     := coalesce(v_row.taps, 0) + p_sign * v_taps;
  if v_row.sessions < 0 or v_row.taps < 0 or 0 > any (v_row.counts) then
    raise exception 'hi_heatmap_totals would go negative';   -- 前からずれていた印。控えに残して作り直す
  end if;

  if v_row.sessions = 0 then
    delete from hi_heatmap_totals where video_id = p_video_id and event_key = p_event_key;
  else
    insert into hi_heatmap_totals (video_id, event_key, sessions, taps, buckets, counts)
    values (p_video_id, p_event_key, v_row.sessions, v_row.taps, v_row.buckets, v_row.counts)
    on conflict (video_id, event_key) do update
      set sessions = excluded.sessions, taps = excluded.taps, buckets = excluded.buckets,
          counts = excluded.counts, rev = excluded.rev;
  end if;
end $$;
revoke all on function public.hi_heatmap_totals_apply(text, text, double precision[], integer) from public, anon, authenticated;

-- ── 保存・変更・削除のたびに呼ばれる処理。3つの表（一覧・色ごと・合計）を同時に合わせる ──
-- 途中で失敗したら3つとも元に戻り（ずれたまま半分だけ残らない）、控えに書く。挙手の保存そのものは通す。
-- lock_timeout: 順番待ちが2秒を超えたら足し込みをあきらめて控えに回す（待ちすぎて保存ごと時間切れにしない）。
create or replace function public.hi_session_agg_sync() returns trigger
language plpgsql security definer set search_path = public set lock_timeout = '2s' as $$
declare
  v_old text;
  v_new text;
  v_msg text;
begin
  if tg_op in ('DELETE', 'UPDATE') then v_old := coalesce(old.special_event_key, ''); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := coalesce(new.special_event_key, ''); end if;

  begin
    -- 色をまとめて送る道具は1回で最大20件を書く。1件目で待ちきれなかったら、残りは待たずに控えへ回す
    -- （2秒待ちが重なって、保存ごと時間切れになるのを防ぐ）
    if current_setting('hi_agg.gave_up', true) = '1' then raise exception 'skipped: lock timeout in the same save'; end if;

    -- 鍵は必ず最初に取る（色ごとの表を先に触ると、色をまとめて送る道具どうしで互いを待ち合うことがある）
    if tg_op = 'UPDATE' and (old.video_id, v_old) > (new.video_id, v_new) then
      perform hi_agg_lock(new.video_id, v_new);
      perform hi_agg_lock(old.video_id, v_old);
    else
      if tg_op in ('DELETE', 'UPDATE') then perform hi_agg_lock(old.video_id, v_old); end if;
      if tg_op in ('INSERT', 'UPDATE') then perform hi_agg_lock(new.video_id, v_new); end if;
    end if;

    if tg_op in ('DELETE', 'UPDATE') then
      update hi_heatmap_counts c
         set cnt = c.cnt - d.n
        from (select floor(t * 20)::int as b, count(*)::int as n
                from unnest(old.timestamps) t
               where t >= 0 and t <= 600
               group by 1) d
       where c.video_id = old.video_id and c.event_key = v_old and c.member_id = old.member_id and c.bucket20 = d.b;
      delete from hi_heatmap_counts where video_id = old.video_id and event_key = v_old and member_id = old.member_id and cnt <= 0;
      delete from hi_session_agg where session_id = old.id;
      perform hi_heatmap_totals_apply(old.video_id, v_old, old.timestamps, -1);
    end if;

    if tg_op in ('INSERT', 'UPDATE') then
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
      select new.video_id, v_new, new.member_id, floor(t * 20)::int, count(*)::int
        from unnest(new.timestamps) t
       where t >= 0 and t <= 600
       group by 4
      on conflict (video_id, event_key, member_id, bucket20) do update
        set cnt = hi_heatmap_counts.cnt + excluded.cnt;

      perform hi_heatmap_totals_apply(new.video_id, v_new, new.timestamps, 1);
    end if;
    return null;
  exception
    when lock_not_available then
      v_msg := sqlerrm;
      perform set_config('hi_agg.gave_up', '1', true);   -- この保存が終わるまでだけ効く
    when others then
      v_msg := sqlerrm;
  end;

  -- ここに来るのは失敗した時だけ。控えに書く（書けなくても挙手の保存は通す）
  raise warning 'hi_session_agg_sync failed (%): %', tg_op, v_msg;
  begin
    if tg_op in ('DELETE', 'UPDATE') then
      insert into hi_agg_failures (video_id, event_key, op, message) values (old.video_id, v_old, tg_op, left(v_msg, 200));
    end if;
    if tg_op = 'INSERT' or (tg_op = 'UPDATE' and (old.video_id, v_old) is distinct from (new.video_id, v_new)) then
      insert into hi_agg_failures (video_id, event_key, op, message) values (new.video_id, v_new, tg_op, left(v_msg, 200));
    end if;
  exception when others then
    raise warning 'hi_agg_failures insert failed: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.hi_session_agg_sync() from public, anon, authenticated;

-- ── 1つの映像×回だけを、遊んだ人の記録から作り直す ──
create function public.hi_agg_rebuild_key(p_video_id text, p_event_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform hi_agg_lock(p_video_id, p_event_key);

  delete from hi_session_agg    where video_id = p_video_id and coalesce(special_event_key, '') = p_event_key;
  delete from hi_heatmap_counts where video_id = p_video_id and event_key = p_event_key;
  delete from hi_heatmap_totals where video_id = p_video_id and event_key = p_event_key;

  insert into hi_session_agg
    (session_id, video_id, session_hash, member_id, played_date,
     bucket_indices, bucket_indices_20, special_mode, special_event_key, hi_count)
  select s.id, s.video_id, hashtext(s.id::text), s.member_id, s.created_at::date,
         array_agg(floor(t.t * 10)::int order by t.t),
         array_agg(floor(t.t * 20)::int order by t.t),
         s.special_mode, s.special_event_key, count(*)::int
    from hi_sessions s, lateral unnest(s.timestamps) t(t)
   where s.video_id = p_video_id and coalesce(s.special_event_key, '') = p_event_key
     and t.t >= 0 and t.t <= 600
   group by s.id;

  insert into hi_heatmap_counts (video_id, event_key, member_id, bucket20, cnt)
  select p_video_id, p_event_key, a.member_id, b, count(*)::int
    from hi_session_agg a, lateral unnest(a.bucket_indices_20) b
   where a.video_id = p_video_id and coalesce(a.special_event_key, '') = p_event_key
   group by a.member_id, b;

  insert into hi_heatmap_totals (video_id, event_key, sessions, taps, buckets, counts)
  select p_video_id, p_event_key,
         (select count(*)::int from hi_session_agg where video_id = p_video_id and coalesce(special_event_key, '') = p_event_key),
         sum(n), array_agg(b order by b), array_agg(n order by b)
    from (select bucket20 as b, sum(cnt)::int as n from hi_heatmap_counts
           where video_id = p_video_id and event_key = p_event_key group by bucket20) x
  having count(*) > 0;
end $$;
revoke all on function public.hi_agg_rebuild_key(text, text) from public, anon, authenticated;

-- ── 見張り: 失敗の控えがあれば、その映像×回だけ作り直す。p_check = true なら先に全部を照らして、ずれも控えに書く ──
-- ふだんは1回に5つまで（作り直している間、その映像×回の保存を待たせるため）。返り値 = 作り直した数。控えが無ければ何も読まずに終わる。
create function public.hi_agg_repair(p_check boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
begin
  if p_check then
    -- 1つの文で見るので、3つの表と記録は同じ瞬間の中身どうしで比べる（保存の途中とぶつからない）
    insert into hi_agg_failures (video_id, event_key, op, message)
    select video_id, event_key, 'CHECK', 'mismatch'
      from (select video_id, coalesce(special_event_key, '') as event_key, count(*) as sessions, sum(k) as taps
              from (select video_id, special_event_key,
                           (select count(*) from unnest(timestamps) t where t >= 0 and t <= 600) as k
                      from hi_sessions) q
             where k > 0 group by 1, 2) s
      full join (select video_id, coalesce(special_event_key, '') as event_key, count(*) as sessions, sum(hi_count) as taps
                   from hi_session_agg group by 1, 2) a using (video_id, event_key)
      full join (select video_id, event_key, sum(cnt) as taps from hi_heatmap_counts group by 1, 2) c using (video_id, event_key)
      full join (select video_id, event_key, sessions, taps, (select sum(x) from unnest(counts) x) as sum_counts
                   from hi_heatmap_totals) h using (video_id, event_key)
     where (s.sessions, s.taps) is distinct from (a.sessions, a.taps)
        or (s.sessions, s.taps) is distinct from (h.sessions::bigint, h.taps::numeric)
        or s.taps is distinct from c.taps
        or s.taps is distinct from h.sum_counts;
    delete from hi_agg_failures where repaired_at < now() - interval '30 days';   -- 片づいた控えを溜めない
  end if;

  -- 印を付けるのは、作り直す前に見えていた控えだけ（作り直している間に増えた控えは次の回で直す）
  for r in select video_id, event_key, array_agg(id) as ids from hi_agg_failures
            where repaired_at is null group by 1, 2
            order by case when p_check then 0 else random() end, 1, 2
            limit case when p_check then null else 5 end loop
    begin
      perform hi_agg_rebuild_key(r.video_id, r.event_key);
      update hi_agg_failures set repaired_at = now() where id = any (r.ids);
      n := n + 1;
    exception when others then   -- 1つが直せなくても、残りは直す（直せなかった物は次の回でもう一度）
      raise warning 'hi_agg_repair failed for % %: %', r.video_id, r.event_key, sqlerrm;
    end;
  end loop;
  return n;
end $$;
revoke all on function public.hi_agg_repair(boolean) from public, anon, authenticated;

-- ── 全部作り直す（管理者だけが呼ぶ）。合計の表も一緒に作り直すようにする ──
create or replace function public.hi_session_agg_rebuild() returns table(sessions bigint, buckets bigint)
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  lock table public.hi_sessions in share row exclusive mode;
  for r in select video_id, coalesce(special_event_key, '') as k from hi_sessions
           union select video_id, coalesce(special_event_key, '') from hi_session_agg
           union select video_id, event_key from hi_heatmap_counts
           union select video_id, event_key from hi_heatmap_totals loop
    perform hi_agg_rebuild_key(r.video_id, r.k);
  end loop;
  return query select (select count(*) from hi_session_agg), (select count(*) from hi_heatmap_counts);
end $$;
revoke all on function public.hi_session_agg_rebuild() from public, anon, authenticated;

-- ── 今ある分の合計を作る ──
insert into public.hi_heatmap_totals (video_id, event_key, sessions, taps, buckets, counts)
select c.video_id, c.event_key, a.n, sum(c.n), array_agg(c.b order by c.b), array_agg(c.n order by c.b)
  from (select video_id, event_key, bucket20 as b, sum(cnt)::int as n
          from public.hi_heatmap_counts group by 1, 2, 3) c
  join (select video_id, coalesce(special_event_key, '') as event_key, count(*)::int as n
          from public.hi_session_agg group by 1, 2) a using (video_id, event_key)
 group by c.video_id, c.event_key, a.n;

-- ── 読み手: 計算のしかたは前と同じで、材料だけを「足し終わった1行」に替える ──
create or replace function public.hi_heatmap(p_video_id text, p_bin_count integer default 256, p_event_key text default null)
returns table(bins integer[], total_sessions integer, total_taps bigint, bin_seconds double precision)
language sql stable set search_path to 'public' as $$
  with one as (
    select sessions, taps, buckets, counts from hi_heatmap_totals
     where video_id = p_video_id and event_key = coalesce(p_event_key, '')
  ),
  src as (
    -- 目盛りの真ん中の時刻で代表させる（前と同じ）
    select (u.b::double precision + 0.5) / 20.0 as t, u.n::bigint as cnt
      from one, lateral unnest(one.buckets, one.counts) u(b, n)
  ),
  tot as (select coalesce((select taps from one), 0)::bigint as n),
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
    coalesce((select sessions from one), 0) as total_sessions,
    (select n from tot) as total_taps,
    ((select v_end from span) / p_bin_count) as bin_seconds;
$$;

commit;

-- ── 見張りを時計にのせる ──
-- 10分ごと: 失敗の控えがある時だけ直す。毎日 日本時間 4:37: 全部を照らす。
select cron.schedule('hi-agg-repair', '*/10 * * * *', $$select public.hi_agg_repair(false)$$);
select cron.schedule('hi-agg-check',  '37 19 * * *',  $$select public.hi_agg_repair(true)$$);
