-- 駅の電車の集める係を、1日1回呼ぶ時計。棚（20270101010000）と受付係（station-collect）を置いて、試し読みが済んでから入れる。
-- 時刻は日本時間の朝。公式 5:07 → 日記 5:17 → ブログ 5:27（ブログの一覧は公式の回が作る）。過ぎた物の片付け 5:47。
-- 止める時: rollback_station_clock.sql（読みに行くのが止まる。棚の中身は3日で自動で隠れる）
begin;

create function public.station_call(p_job text) returns void
language sql security definer set search_path = public, pg_temp as $$
  select net.http_post(
    url := 'https://wlsahwinqoajqmrkabqo.supabase.co/functions/v1/station-collect?job=' || p_job,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-station-key', (select key from station_keys where name = 'collect')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$$;
revoke all on function public.station_call(text) from public, anon, authenticated;

select cron.schedule('station-hp',    '7 20 * * *',  $$select public.station_call('hp')$$);
select cron.schedule('station-diary', '17 20 * * *', $$select public.station_call('diary')$$);
select cron.schedule('station-blog',  '27 20 * * *', $$select public.station_call('blog')$$);
select cron.schedule('station-sweep', '47 20 * * *', $$select public.station_sweep()$$);

commit;
