-- ハイ！テンション・灰toダイヤモンドの保存（hi_sessions）の再発防止（2026-12-11 Hop 承認）。
-- 背景: 平井美葉さん回で、受付の名簿に回の名前を足し忘れ、遊んでくれた人の記録を断っていた。
--       映像の番号と色（メンバー）にも同じ名簿の札があり、足し忘れると同じことが起きる。
--
-- 1) 映像の番号と色の札を、名簿から「形」だけを見る札に変える。
--    映像: 英字・数字・-・_ の11字（YouTube の番号の形）。色: 英小文字・数字・_ の32字以内。
--    適用前に今の 5,693 件がすべて新しい札に収まることを確かめた（2026-12-11）。
--    戻し方: 下の2つの札を消して、前の名簿の札（2026-09-07 の形）を付け直す。
alter table public.hi_sessions drop constraint if exists hi_sessions_video_id_check;
alter table public.hi_sessions
  add constraint hi_sessions_video_id_check check (video_id ~ '^[A-Za-z0-9_-]{11}$');

alter table public.hi_sessions drop constraint if exists hi_sessions_member_id_check;
alter table public.hi_sessions
  add constraint hi_sessions_member_id_check check (member_id ~ '^[a-z0-9_]{1,32}$');

-- 2) 受付が送信を断った時の記録。見張り（チャンネルへの知らせ）はこの棚を読む。
--    個人を特定できるもの（回線の番号・その印・遊んだ人の番号・端末の名前）は入れない。
--    書くのは受付（サービス用の鍵）だけ。外からは読めも書けもしない（カギをかけ、通り道を作らない）。
create table if not exists public.hi_rejections (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  endpoint text not null check (char_length(endpoint) <= 64),
  status smallint not null,
  reason text not null check (char_length(reason) <= 64),
  field text check (field is null or char_length(field) <= 32),
  value text check (value is null or char_length(value) <= 64),
  detail text check (detail is null or char_length(detail) <= 200)
);
alter table public.hi_rejections enable row level security;
revoke all on public.hi_rejections from anon, authenticated;
create index if not exists hi_rejections_created_at_idx on public.hi_rejections (created_at desc);

-- 30日より古い記録は毎日消す（日本時間 4:17）。
select cron.schedule(
  'cleanup-hi-rejections',
  '17 19 * * *',
  $$DELETE FROM public.hi_rejections WHERE created_at < now() - interval '30 days'$$
);
