-- 推し転：点の計算に使う配点（Hop 決定 2026-12-24）。確認用と本番で1行ずつ。
-- 画面からは読めも書けもしない。読むのは受付係（/api/oshiten-score）だけで、秘密の鍵で読む。
-- この倉庫のソースは誰でも見られるので、配点の数字はここに書かない（表の中にだけ置く）。
create table public.oshiten_score_weights (
  env text primary key check (env in ('preview', 'production')),
  weights jsonb not null check (jsonb_typeof(weights) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.oshiten_score_weights enable row level security;
revoke all on table public.oshiten_score_weights from public, anon, authenticated;
grant select on table public.oshiten_score_weights to service_role;
