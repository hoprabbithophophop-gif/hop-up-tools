-- 推し転：使ってよいと許可をもらった「お見送り会で言うひとこと」を受け取る棚（Hop 決定 2026-12-25）。
-- 棚の列は 番号・日付・文・合う返し方・言葉 だけ。名前・接続元・端末の印・時刻は持たない。番号も並び順の分からない物にする。
-- 書けるのは受付係（/api/oshiten-line）が下の窓口を通した時だけで、画面の鍵からは読むことも書くこともできない。
create table public.oshiten_lines (
  id uuid primary key default gen_random_uuid(),
  day date not null default ((now() at time zone 'Asia/Tokyo')::date),
  line text not null check (char_length(line) between 1 and 400),
  reply text not null check (reply in ('s', 'k', 'n', 'l')),
  lang text not null check (lang in ('ja', 'en', 'ko', 'th', 'tw')),
  unique (line, reply, lang)
);
create index oshiten_lines_day_idx on public.oshiten_lines (day);
alter table public.oshiten_lines enable row level security;
revoke all on table public.oshiten_lines from public, anon, authenticated;
grant select, insert, update, delete on table public.oshiten_lines to service_role;

-- 窓口：「数える・残す・連投よけの印を付ける」を、1件ずつ順番に行う（別々にすると、同時に送られた時に全員が「まだ0回」に見えて上限が効かない）。
-- 返事は ok（預かった。同じ文がもうある時も）・many（同じ接続元から1時間に5件をこえた）・full（1日300件をこえた）・closed（全部で2万件をこえた）。
-- 連投よけの印（接続元を元に戻せない形にした値）は別の棚 rate_limit_log に置き、約1時間で消す。
create function public.oshiten_line_add(p_line text, p_reply text, p_lang text, p_ip_hash text) returns text
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('oshiten_line_add', 0));
  delete from public.rate_limit_log where endpoint = 'oshiten-line' and created_at < now() - interval '1 hour';
  if (select count(*) from public.rate_limit_log where endpoint = 'oshiten-line' and ip_hash = p_ip_hash) >= 5 then
    return 'many';
  end if;
  if (select count(*) from public.oshiten_lines) >= 20000 then
    return 'closed';
  end if;
  if (select count(*) from public.oshiten_lines where day = (now() at time zone 'Asia/Tokyo')::date) >= 300 then
    return 'full';
  end if;
  insert into public.oshiten_lines (line, reply, lang) values (p_line, p_reply, p_lang) on conflict do nothing;
  insert into public.rate_limit_log (ip_hash, endpoint) values (p_ip_hash, 'oshiten-line');
  return 'ok';
end $$;
revoke all on function public.oshiten_line_add(text, text, text, text) from public, anon, authenticated;
grant execute on function public.oshiten_line_add(text, text, text, text) to service_role;
