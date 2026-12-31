begin;
select cron.unschedule(jobname) from cron.job where jobname in ('station-hp', 'station-diary', 'station-blog', 'station-sweep');
drop function if exists public.station_call(text);
commit;
