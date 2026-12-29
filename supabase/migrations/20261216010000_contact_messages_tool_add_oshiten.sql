-- 問い合わせの棚の「対象ツール」の決まりに oshiten（推し転）を足す（2026-12-16 Hop 決定）。
-- これを本番の棚に入れる前に functions/api/contact.ts だけ先に出すと、推し転を選んだ問い合わせの保存が弾かれる
alter table public.contact_messages drop constraint contact_messages_tool_chk;
alter table public.contact_messages add constraint contact_messages_tool_chk check (
  tool is null or tool = any (array['fc-ticket', 'youtube', 'the-ballad', 'hi-tension', 'arigato-beat', 'hai-to-diamond', 'crossword', 'oshiten', 'site']::text[])
);
