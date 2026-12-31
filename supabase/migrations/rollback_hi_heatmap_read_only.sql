-- 軽い戻し方: 盛り上がり表（hi_heatmap）の読み方だけを、色ごとの表を足し直す前の形に戻す。
-- 合計の足し引き・見張り・一覧の写しはそのまま動き続ける。数字がおかしい時に、まずこれを流す。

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
