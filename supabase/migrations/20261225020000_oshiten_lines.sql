-- 推し転：使ってよいと許可をもらった「お見送り会で言うひとこと」を受け取る棚（Hop 決定 2026-12-25）。
-- 残すのは 文・合う返し方・言葉・受け取った日付 だけ。名前・接続元・端末の印・時刻は持たない（番号も並び順の分からない物にする）。
-- 同じ文は1行にまとめる。書けるのは受付係（/api/oshiten-line）だけで、画面からは読むことも書くこともできない。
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

-- 全体の上限：1日300件まで。受付係の連投よけをすり抜けられても、棚があふれないようにする
create function public.oshiten_lines_guard() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.oshiten_lines where day = (now() at time zone 'Asia/Tokyo')::date) >= 300 then
    raise exception 'oshiten_lines daily limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.oshiten_lines_guard() from public, anon, authenticated;
create trigger oshiten_lines_guard before insert on public.oshiten_lines
  for each row execute function public.oshiten_lines_guard();
