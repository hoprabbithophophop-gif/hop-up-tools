begin;
select cron.unschedule(jobname) from cron.job where jobname like 'station-%';
commit;
