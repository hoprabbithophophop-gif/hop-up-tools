-- 先に rollback_station_clock.sql を流す。駅の電車の棚を全部消す（ほかの道具の棚には触らない）。
-- 集めた物は集め直せるが、「止めた物の一覧」だけは戻らない。流す前に select * from station_stops; の結果を控える
begin;
drop function if exists public.station_feed(), public.station_retry(text), public.station_call(text, boolean), public.station_sweep(), public.station_fail(text, text),
  public.station_save(text, jsonb, jsonb, jsonb, jsonb), public.station_begin(text), public.station_blogs(), public.station_is_stopped(text), public.station_stop(text, boolean),
  public.station_mark(), public.station_keys_for(text), public.station_told(text, text), public.station_url(text),
  public.station_hidden(public.station_items), public.station_account_hidden(public.station_accounts), public.station_name(text);
drop table if exists public.station_items, public.station_accounts, public.station_stops, public.station_keys, public.station_sources;
commit;
