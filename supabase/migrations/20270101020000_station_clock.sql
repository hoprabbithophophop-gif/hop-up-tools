-- 駅の電車の集める係を、1日1回呼ぶ時計。棚（20270101010000）と受付係（station-collect）を置いて、試し読みと1回目の保存が済んでから入れる。
-- 時刻は日本時間の朝。公式 5:07 → 日記 5:17 → ブログ 5:27（ブログの一覧は公式の回が作る）。過ぎた物の片付け 5:47。
-- その日まだ取れていない物だけ、1時間後にもう1回（断られた日は行かない）。
-- 止める時: rollback_station_clock.sql（読みに行くのが止まる。棚の中身は3日で自動で隠れる）
begin;

select cron.schedule('station-hp',          '7 20 * * *',  $$select public.station_call('hp')$$);
select cron.schedule('station-diary',       '17 20 * * *', $$select public.station_call('diary')$$);
select cron.schedule('station-blog',        '27 20 * * *', $$select public.station_call('blog')$$);
select cron.schedule('station-sweep',       '47 20 * * *', $$select public.station_sweep()$$);
select cron.schedule('station-hp-again',    '7 21 * * *',  $$select public.station_retry('hp')$$);
select cron.schedule('station-diary-again', '17 21 * * *', $$select public.station_retry('diary')$$);
select cron.schedule('station-blog-again',  '27 21 * * *', $$select public.station_retry('blog')$$);

commit;
