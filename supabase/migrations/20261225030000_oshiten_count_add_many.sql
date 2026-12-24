-- 推し転：1回の遊びの細かい数を、まとめて1回で足す窓口（Hop 決定 2026-12-25「集める情報は全部足そう」）
-- 表の形は変えない。残すのは今までと同じ「日付・何が・割合・回数」だけ。話しかけごとに呼ぶと倉庫が混むので、1回の遊びの分を1度で足す。
-- 画面からは呼べない。呼ぶのは受付係（/api/oshiten-count）だけで、名前と回数は受付係が確かめてから渡す。

create function public.oshiten_count_add_many(p_items jsonb, p_rate integer) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.oshiten_counts (day, event, rate, n)
  select (now() at time zone 'Asia/Tokyo')::date, k, p_rate, least(greatest(v::integer, 1), 100)
  from jsonb_each_text(p_items) as t(k, v)
  order by k -- 同時に来ても、いつも同じ順に行を押さえる（にらみ合いで止まらないように）
  limit 50
  on conflict (day, event, rate) do update set n = public.oshiten_counts.n + excluded.n;
$$;

revoke all on function public.oshiten_count_add_many(jsonb, integer) from public, anon, authenticated;
grant execute on function public.oshiten_count_add_many(jsonb, integer) to service_role;
