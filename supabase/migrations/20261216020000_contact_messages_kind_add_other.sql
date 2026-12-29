-- 問い合わせの種類に「その他」(other) を足す（2026-12-16 Hop 決定。配信のお知らせや権利者のお申し出に合う種類が無かったため）。
-- これを本番の棚に入れる前に functions/api/contact.ts だけ先に出すと、その他を選んだ問い合わせの保存が弾かれる
alter table public.contact_messages drop constraint contact_messages_kind_chk;
alter table public.contact_messages add constraint contact_messages_kind_chk check (
  kind = any (array['bug', 'request', 'question', 'other', 'report']::text[])
);
