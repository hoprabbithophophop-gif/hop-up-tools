-- 駅の電車（メディア・SNS・チケットの公式分）の棚。今ある棚には触らない。
-- 残すのは名前・日付・元ページへのリンクだけ。過ぎた物は消す。
-- 外から直接は読めない・書けない。画面が読むのは station_feed() の返事だけ。
-- 戻し方: rollback_station_feed.sql（全部消える。ほかの道具には影響しない）
begin;

create table public.station_sources (
  key        text primary key check (key in ('hp', 'blog', 'diary')),
  ok_at      timestamptz,             -- 最後に成功した時刻
  tried_at   timestamptz,
  why        text check (char_length(why) <= 60),   -- 最後の失敗の札（本文は入れない）
  shape      jsonb                    -- 件数だけ
);
insert into public.station_sources (key) values ('hp'), ('blog'), ('diary');

create table public.station_items (
  id         text primary key check (char_length(id) <= 160),
  source     text not null references public.station_sources (key),
  line       text not null check (line in ('media', 'ticket', 'sns')),
  kind       text not null check (char_length(kind) <= 10),
  name       text not null check (char_length(name) between 1 and 120),
  groups     text[] not null default '{}',   -- 空 = ハロプロ全体
  members    text[] not null default '{}',
  at         timestamptz not null,
  all_day    boolean not null default false,
  url        text not null check (url ~ '^https://' and char_length(url) <= 500),
  first_seen timestamptz not null default now()
);
create index station_items_source_at_idx on public.station_items (source, at);

create table public.station_accounts (
  service    text not null check (service in ('x', 'instagram', 'tiktok', 'blog')),
  account    text not null check (char_length(account) <= 60),
  url        text not null check (url ~ '^https://' and char_length(url) <= 200),
  group_name text,
  owner      text,
  primary key (service, account)
);

-- 表示を止める物の一覧。出どころ（hp・links・blog・diary・fc・youtube）か、1件（hp:… blog:… diary:… fc:記事の番号 youtube:動画の番号）
create table public.station_stops (
  key        text primary key check (key ~ '^(hp|links|blog|diary|fc|youtube)(:.+)?$' and char_length(key) <= 160),
  stopped_at timestamptz not null default now()
);

-- 集める係を呼ぶための合言葉。倉庫が自分で作る（人は見ない・運ばない）
create table public.station_keys (
  name text primary key,
  key  text not null
);
insert into public.station_keys values ('collect', encode(extensions.gen_random_bytes(32), 'hex'));

alter table public.station_sources  enable row level security;
alter table public.station_items    enable row level security;
alter table public.station_accounts enable row level security;
alter table public.station_stops    enable row level security;
alter table public.station_keys     enable row level security;
revoke all on public.station_sources, public.station_items, public.station_accounts, public.station_stops, public.station_keys from public, anon, authenticated;
grant select, insert, update, delete on public.station_sources, public.station_items, public.station_accounts, public.station_stops, public.station_keys to service_role;

-- 止める・戻す（1回の操作）: select station_stop('hp');  select station_stop('hp:…');  戻す時は select station_stop('hp', false);
create function public.station_stop(p_key text, p_on boolean default true) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_on then
    insert into station_stops (key) values (p_key) on conflict (key) do nothing;
  else
    delete from station_stops where key = p_key;
  end if;
  return case when p_on then '止めた: ' else '戻した: ' end || p_key;
end $$;

create function public.station_is_stopped(p_key text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from station_stops where key = p_key);
$$;

-- 集めた物をまとめて入れる。途中で失敗したら全部なかったことになる
create function public.station_save(p_source text, p_rows jsonb, p_prune jsonb, p_accounts jsonb, p_shape jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_first boolean;
  v_had   integer;
  v_new   integer := jsonb_array_length(p_rows);
begin
  select ok_at is null into strict v_first from station_sources where key = p_source for update;

  -- 急に3割より少なくなったら、読み違いとみなして入れ替えない
  if p_prune is null then
    select count(*) into v_had from station_items where source = p_source and at > now();
    if v_had >= 20 and v_new < v_had * 0.3 then raise exception 'station_shrunk'; end if;
  end if;

  insert into station_items as t (id, source, line, kind, name, groups, members, at, all_day, url, first_seen)
  select r.id, p_source, r.line, r.kind, r.name, coalesce(r.groups, '{}'), coalesce(r.members, '{}'), r.at, r.all_day, r.url,
         -- 初めて集めた回は、全部が「新着」にならないよう古い物として入れる
         case when v_first then now() - interval '7 days' else now() end
    from jsonb_to_recordset(p_rows) as r(id text, line text, kind text, name text, groups text[], members text[], at timestamptz, all_day boolean, url text)
  on conflict (id) do update
     set line = excluded.line, kind = excluded.kind, name = excluded.name, groups = excluded.groups, members = excluded.members,
         at = excluded.at, all_day = excluded.all_day, url = excluded.url
   where t.source = p_source;

  -- 元のページから無くなった物を消す
  if p_prune is null then
    delete from station_items i where i.source = p_source
      and not exists (select 1 from jsonb_array_elements(p_rows) r where r->>'id' = i.id);
  else
    delete from station_items i using jsonb_to_recordset(p_prune) as p(prefix text, "from" timestamptz)
     where i.source = p_source and starts_with(i.id, p.prefix) and i.at >= p."from"
       and not exists (select 1 from jsonb_array_elements(p_rows) r where r->>'id' = i.id);
  end if;

  if p_accounts is not null then
    delete from station_accounts;
    insert into station_accounts (service, account, url, group_name, owner)
    select a.service, a.account, a.url, a.group_name, a.owner
      from jsonb_to_recordset(p_accounts) as a(service text, account text, url text, group_name text, owner text);
  end if;

  update station_sources set ok_at = now(), tried_at = now(), why = null, shape = p_shape where key = p_source;
  perform station_sweep();
end $$;

create function public.station_fail(p_source text, p_why text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update station_sources set tried_at = now(), why = left(p_why, 60) where key = p_source;
$$;

-- 過ぎた物を消す。集める係が止まっていても、時計が毎日呼ぶ
create function public.station_sweep() returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from station_items
   where (line <> 'sns' and at < now() - interval '1 day')
      or (line = 'sns' and at < now() - interval '14 days');
$$;

-- 画面が読む口。出すのは、止めていない・最後の成功から3日以内の出どころの、過ぎていない物だけ
create function public.station_feed() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with live as (
    select s.key from station_sources s
     where s.ok_at > now() - interval '3 days'
       and not exists (select 1 from station_stops x where x.key = s.key)
  )
  select jsonb_build_object(
    'v', 1,
    'sources', (select jsonb_agg(jsonb_build_object('key', s.key, 'ok_at', s.ok_at, 'state',
        case when exists (select 1 from station_stops x where x.key = s.key) then 'stopped'
             when s.key in (select key from live) then 'ok' else 'stale' end) order by s.key) from station_sources s),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'line', i.line, 'kind', i.kind, 'name', i.name, 'groups', i.groups, 'members', i.members,
                                          'at', i.at, 'all_day', i.all_day, 'url', i.url, 'first_seen', i.first_seen) order by i.at, i.id)
        from station_items i
       where i.source in (select key from live)
         and not exists (select 1 from station_stops x where x.key = i.id)
         and case when i.line = 'sns' then i.at > now() - interval '14 days'
                  when i.all_day then i.at + interval '1 day' > now()
                  else i.at > now() end), '[]'::jsonb),
    'accounts', case when exists (select 1 from station_stops where key = 'links') then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('service', a.service, 'account', a.account, 'url', a.url, 'group', a.group_name, 'owner', a.owner) order by a.service, a.account)
        from station_accounts a), '[]'::jsonb) end,
    'stops', coalesce((select jsonb_agg(key order by key) from station_stops where key ~ '^(fc|youtube)(:|$)'), '[]'::jsonb)
  );
$$;

revoke all on function public.station_stop(text, boolean), public.station_is_stopped(text), public.station_save(text, jsonb, jsonb, jsonb, jsonb),
  public.station_fail(text, text), public.station_sweep(), public.station_feed() from public, anon, authenticated;
grant execute on function public.station_stop(text, boolean), public.station_is_stopped(text), public.station_save(text, jsonb, jsonb, jsonb, jsonb),
  public.station_fail(text, text), public.station_sweep() to service_role;
grant execute on function public.station_feed() to anon, authenticated, service_role;

commit;
