-- 推し転：結果ページとボタンが押された回数の、日ごとの数え（Hop 決定 2026-11-28）
-- 残すのは「日本時間の日付・何が・何人に1人の割合で数えたか・回数」だけ。誰が押したかは残さない（接続元も端末の印も入れない）。
-- 画面からは読めも書けもしない。書くのは受付係（/api/oshiten-count）だけで、秘密の鍵で下の窓口を呼ぶ。

create table public.oshiten_counts (
  day date not null,
  event text not null check (char_length(event) between 1 and 20),
  -- 何人に1人の割合で数えたか（1000 なら千人に1人）。割合を変えた日の前後を分けて読めるように、数えと一緒に残す。
  -- 決まった5つの値だけにする（外から割合を変えて送られても、行が増えないように。受付係の RATES と同じ並び）
  rate integer not null check (rate in (1, 10, 100, 1000, 10000)),
  n bigint not null default 0,
  primary key (day, event, rate)
);

alter table public.oshiten_counts enable row level security;
revoke all on table public.oshiten_counts from public, anon, authenticated;

-- 今日（日本時間）の行に1足す。行が無ければ作る
create function public.oshiten_count_add(p_event text, p_rate integer) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.oshiten_counts (day, event, rate, n)
  values ((now() at time zone 'Asia/Tokyo')::date, p_event, p_rate, 1)
  on conflict (day, event, rate) do update set n = public.oshiten_counts.n + 1;
$$;

revoke all on function public.oshiten_count_add(text, integer) from public, anon, authenticated;
grant execute on function public.oshiten_count_add(text, integer) to service_role;
