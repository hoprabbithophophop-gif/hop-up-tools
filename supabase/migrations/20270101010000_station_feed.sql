-- 駅の電車（メディア・SNS・チケットの公式分）の棚。今ある棚には触らない。
-- 残すのは名前・日付・元ページへのリンクだけ。過ぎた物は消す。
-- 外から直接は読めない・書けない。画面が読むのは station_feed() の返事だけ。
--
-- つなぐ順番（前の段が合になってから次へ。1〜5 では公開中の画面は変わらない）
--   1 この棚を作る                     → select station_feed(); が返る
--   2 受付係 station-collect を置く     → 入口の JWT 確認は切る（verify_jwt=false。守りは合言葉）。鍵なしで呼ぶと {"error":"forbidden"} の 403。401 なら設定違い
--   3 形だけ見る                       → select station_call('hp', true); と 'diary'。返事は net._http_response。ok と、件数（shape の all・no_group・unknown_kind・no_station）を見る
--   4 1回だけ本当に集める               → select station_call('hp'); → 'diary'。station_sources の ok_at が入る（試し読みは保存を通らないので、必ずこの段で保存を確かめる）
--   5 確認用ページを ?feed=live で見る
--   6 時計を入れる（20270101020000）
--   7 本線へ送る                       → 見張り（station watch）を手で1回動かして合を見る
-- 戻す順番: 急ぐ時は select station_stop('hp'); など（次に画面を開いた人から消える）→ 本線を戻す → rollback_station_clock.sql → station_stops を控えてから rollback_station_feed.sql → 受付係を消す
begin;

create table public.station_sources (
  key        text primary key check (key in ('hp', 'blog', 'diary')),
  ok_at      timestamptz,             -- 最後に成功した時刻
  tried_at   timestamptz,
  why        text check (char_length(why) <= 60),   -- 最後の失敗の札（本文は入れない）
  shape      jsonb,                   -- 件数だけ
  shrunk_since timestamptz            -- 急に減ったまま続いている時の、始まり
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

-- 表示を止める物の一覧。
--   出どころ: hp・links・blog・diary・fc・youtube
--   1件: hp:… blog:名前:番号 diary:… fc:記事の番号（か元ページの住所） youtube:動画の番号
--   まとめて: blog:名前（ブログ1つ） links:x:名前（入口1つ） person:氏名（その人のブログ・予定・入口の全部。FC締切と動画は別）
-- 公式の1件を止めた時は、その時の中身も控える（見出しや日付が直されて番号が変わっても、隠したままにするため）
create table public.station_stops (
  key        text primary key check (key ~ '^(hp|links|blog|diary|fc|youtube)(:.+)?$|^person:.+$' and char_length(key) <= 520),
  stopped_at timestamptz not null default now(),
  kind       text,
  name       text,
  groups     text[],
  at         timestamptz,
  url        text
);

-- 集める係を呼ぶための合言葉。倉庫が自分で作る（人は見ない・運ばない）
create table public.station_keys (
  name text primary key,
  key  text not null
);
-- アメブロは、機械向けの決まりの紙（robots.txt）が読めないので、扱いが決まるまで止めた状態で始める
insert into public.station_stops (key) values ('blog');
insert into public.station_keys values ('collect', encode(extensions.gen_random_bytes(32), 'hex'));

alter table public.station_sources  enable row level security;
alter table public.station_items    enable row level security;
alter table public.station_accounts enable row level security;
alter table public.station_stops    enable row level security;
alter table public.station_keys     enable row level security;
revoke all on public.station_sources, public.station_items, public.station_accounts, public.station_stops, public.station_keys from public, anon, authenticated;
grant select, insert, update, delete on public.station_sources, public.station_items, public.station_accounts, public.station_stops, public.station_keys to service_role;

-- 氏名の比べ方（空白を無視する）
create function public.station_name(p text) returns text
language sql immutable set search_path = public, pg_temp as $$ select regexp_replace(p, '[\s　]+', '', 'g') $$;

-- この1件は止めてあるか
create function public.station_hidden(i public.station_items) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from station_stops x
     where x.key = i.id
        or (i.source = 'blog' and lower(x.key) = 'blog:' || lower(split_part(i.id, ':', 2)))
        or (x.key like 'person:%' and exists (select 1 from unnest(i.members) m where 'person:' || station_name(m) = station_name(x.key)))
        -- 止めた物の番号が棚から消えた後の、よく似た物（公式が見出し・日付・リンク・グループを直した時）
        or (i.source = 'hp' and x.kind = i.kind
            and (x.at > now() - interval '1 day' or (x.kind in ('テレビ', 'ラジオ', 'WEB') and x.stopped_at > now() - interval '120 days'))
            and not exists (select 1 from station_items o where o.id = x.key)
            and ((x.url = i.url and x.url <> 'https://helloproject.com/schedule/')
              or (x.name = i.name and x.kind not in ('テレビ', 'ラジオ', 'WEB'))
              or ((x.at at time zone 'Asia/Tokyo')::date = (i.at at time zone 'Asia/Tokyo')::date and (x.groups && i.groups or x.groups = i.groups)))));
$$;

-- 止める・戻す（1回の操作）。番号・元ページの住所・person:氏名 のどれでもよい。返事に、いま隠れた件数が出る
--   select station_stop('hp');  select station_stop('https://…');  select station_stop('person:…');  戻す時は select station_stop('hp', false);
create function public.station_stop(p_key text, p_on boolean default true) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  k   text := btrim(p_key);
  one text;
  n   integer := 0;
  v_before integer;
  v_after  integer;
begin
  if not p_on then
    delete from station_stops where key = k or url = k or key = 'fc:' || k;
    get diagnostics n = row_count;
    return case when n > 0 then '戻した: ' else '当たる物がありません: ' end || k;
  end if;

  if k ~ '^https?://' then
    if k = 'https://helloproject.com/schedule/' then return '当たる物がありません: 公式の予定表の住所では1件に決められない'; end if;
    for one in
      select id from station_items where url = k
      union select 'links:' || service || ':' || account from station_accounts where rtrim(url, '/') = rtrim(k, '/')
      union select 'youtube:' || m[1] from regexp_matches(k, '^https?://(?:[a-z]+\.)?(?:youtube\.com|youtu\.be)/(?:watch\?(?:.*&)?v=|shorts/|embed/|live/)?([A-Za-z0-9_-]{11})(?:[?&/#]|$)') m
    loop
      perform station_stop(one);
      n := n + 1;
    end loop;
    if n = 0 and k ~ '^https://(www\.)?upfc\.jp/' then
      insert into station_stops (key) values ('fc:' || k) on conflict (key) do nothing;
      return '止めた: FC締切のうち、元ページがこの住所の物（画面の側で隠す）';
    end if;
    return case when n > 0 then '止めた: ' || n || '件 ' else '当たる物がありません: ' end || k;
  end if;

  if k in ('hp', 'links', 'blog', 'diary', 'fc', 'youtube') or k ~ '^(fc|youtube):.+' then
    insert into station_stops (key) values (k) on conflict (key) do nothing;
    return '止めた: ' || k;
  end if;

  select (select count(*) from station_items i where not station_hidden(i)) + (select count(*) from station_accounts a where not station_account_hidden(a)) into v_before;
  if k ~ '^person:.+' then
    insert into station_stops (key) values (k) on conflict (key) do nothing;
  elsif k ~ '^blog:[^:]+$' and exists (select 1 from station_accounts where service = 'blog' and lower(account) = lower(substr(k, 6)))
     or exists (select 1 from station_accounts where 'links:' || service || ':' || lower(account) = lower(k)) then
    insert into station_stops (key) values (k) on conflict (key) do nothing;
  else
    insert into station_stops (key, kind, name, groups, at, url)
    select i.id, i.kind, i.name, i.groups, i.at, i.url from station_items i where i.id = k on conflict (key) do nothing;
    if not exists (select 1 from station_stops where key = k) then return '当たる物がありません: ' || k; end if;
  end if;
  select (select count(*) from station_items i where not station_hidden(i)) + (select count(*) from station_accounts a where not station_account_hidden(a)) into v_after;
  return '止めた: ' || k || '（いま隠れたのは ' || (v_before - v_after) || '件。これから入る物も隠す）';
end $$;

-- この入口は止めてあるか
create function public.station_account_hidden(a public.station_accounts) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from station_stops x
    where lower(x.key) = 'links:' || a.service || ':' || lower(a.account)
       or (a.service = 'blog' and lower(x.key) = 'blog:' || lower(a.account))
       or (x.key like 'person:%' and a.owner is not null and station_name(x.key) = 'person:' || station_name(a.owner)));
$$;

-- 読みに行くブログ（止めた物は読みにも行かない）
create function public.station_blogs() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('account', a.account, 'group_name', a.group_name, 'owner', a.owner) order by a.account), '[]'::jsonb)
    from station_accounts a where a.service = 'blog' and not station_account_hidden(a);
$$;

-- 始めた印。時間切れで黙って終わった時も「始めたが終わっていない」と分かる。前の回の件数を返す
create function public.station_begin(p_source text) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update station_sources set tried_at = now(), why = 'started' where key = p_source returning coalesce(shape, '{}'::jsonb);
$$;

create function public.station_is_stopped(p_key text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from station_stops where key = p_key);
$$;

-- 集めた物をまとめて入れる。途中で失敗したら全部なかったことになる
create function public.station_save(p_source text, p_rows jsonb, p_prune jsonb, p_accounts jsonb, p_shape jsonb) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_first boolean;
  v_had   integer;
  v_since timestamptz;
  v_new   integer := jsonb_array_length(p_rows);
begin
  select ok_at is null, shrunk_since into strict v_first, v_since from station_sources where key = p_source for update;

  -- 急に3割より少なくなったら、読み違いとみなして入れ替えない。3回目の朝も同じなら、本当に減ったとみなして受け入れる
  if p_prune is null then
    select count(*) into v_had from station_items where source = p_source and (line = 'sns' or at > now());
    if v_had >= 20 and v_new < v_had * 0.3 and coalesce(v_since, now()) > now() - interval '44 hours' then
      update station_sources set shrunk_since = coalesce(v_since, now()) where key = p_source;
      return 'station_shrunk';
    end if;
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
    delete from station_accounts where true;  -- 倉庫の安全装置が、条件の無い全消しを断るため
    insert into station_accounts (service, account, url, group_name, owner)
    select a.service, a.account, a.url, a.group_name, a.owner
      from jsonb_to_recordset(p_accounts) as a(service text, account text, url text, group_name text, owner text);
  end if;

  update station_sources set ok_at = now(), tried_at = now(), why = null, shape = p_shape, shrunk_since = null where key = p_source;
  perform station_sweep();
  return 'ok';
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
         and not station_hidden(i)
         and case when i.line = 'sns' then i.at > now() - interval '14 days'
                  when i.all_day then i.at + interval '1 day' > now()
                  else i.at > now() end), '[]'::jsonb),
    'accounts', case when exists (select 1 from station_stops where key in ('links', 'hp'))
                       or not exists (select 1 from station_sources where key = 'hp' and ok_at > now() - interval '14 days') then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('service', a.service, 'account', a.account, 'url', a.url, 'group', a.group_name, 'owner', a.owner) order by a.service, a.account)
        from station_accounts a where not station_account_hidden(a)), '[]'::jsonb) end,
    'stops', coalesce((select jsonb_agg(key order by key) from station_stops where key ~ '^(fc|youtube)(:|$)'), '[]'::jsonb)
  );
$$;

-- 集める係を呼ぶ。p_dry を true にすると、読むだけで棚に書かない（件数だけ返る。返事は net._http_response で見る）
create function public.station_call(p_job text, p_dry boolean default false) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return net.http_post(
    url := 'https://wlsahwinqoajqmrkabqo.supabase.co/functions/v1/station-collect?job=' || p_job || case when p_dry then '&dry=1' else '' end,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-station-key', (select key from station_keys where name = 'collect')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
end $$;

-- その日まだ取れていない物だけ、もう1回呼ぶ。断られた日と、決まりで禁止の日は呼ばない
create function public.station_retry(p_job text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from station_sources where key = p_job and coalesce(ok_at, '-infinity') < now() - interval '3 hours'
                and coalesce(why, '') !~ '^(refused|robots|page_refused)')
     and not station_is_stopped(p_job) then
    perform station_call(p_job);
  end if;
end $$;

revoke all on function public.station_name(text), public.station_hidden(public.station_items), public.station_account_hidden(public.station_accounts),
  public.station_stop(text, boolean), public.station_is_stopped(text), public.station_blogs(), public.station_begin(text),
  public.station_save(text, jsonb, jsonb, jsonb, jsonb), public.station_fail(text, text), public.station_sweep(), public.station_feed(),
  public.station_call(text, boolean), public.station_retry(text) from public, anon, authenticated;
grant execute on function public.station_name(text), public.station_hidden(public.station_items), public.station_account_hidden(public.station_accounts),
  public.station_stop(text, boolean), public.station_is_stopped(text), public.station_blogs(), public.station_begin(text),
  public.station_save(text, jsonb, jsonb, jsonb, jsonb), public.station_fail(text, text), public.station_sweep() to service_role;
grant execute on function public.station_feed() to anon, authenticated, service_role;

commit;
