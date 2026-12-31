-- 先に rollback_station_clock.sql を流す。駅の電車の棚を全部消す（ほかの道具の棚には触らない）
begin;
drop function if exists public.station_feed(), public.station_sweep(), public.station_fail(text, text), public.station_save(text, jsonb, jsonb, jsonb, jsonb),
  public.station_is_stopped(text), public.station_stop(text, boolean);
drop table if exists public.station_items, public.station_accounts, public.station_stops, public.station_keys, public.station_sources;
commit;
