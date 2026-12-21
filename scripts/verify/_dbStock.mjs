// 本番の倉庫（Supabase）の読み取りを手元の写しで返す部品の入口。確かめの台本が本番へ何度も読みに行かないようにする。
// 部品はこの PC のホームにだけある（使い方・件数の上限・HOP_DB_LIVE=1 の説明は部品の頭）。無い所では今までどおり本番を読む
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FILE = path.join(homedir(), '.claude', 'scripts', 'hop-db-stock.mjs');
export const db = existsSync(FILE) ? await import(pathToFileURL(FILE).href) : null;
if (!db) console.error(`[hop-db-stock] 注意: ${FILE} が無いので、倉庫の読み取りは写しを使わず本番へ行く`);

/** 控え室が困った事（上限・失敗・期限の切れた写し）を1行にする。無ければ空 */
export const dbTrouble = () => {
  const { full = 0, bad = 0, old = 0 } = db?.count ?? {};
  return [full && `上限で返せなかった ${full} 件`, bad && `本番が失敗した ${bad} 件`, old && `期限の切れた写しで返した ${old} 件`].filter(Boolean).join('・');
};
// 中身が欠けた画面や古い画面を見て合格にしないよう、困った事があった台本は、自分では合格と言っていても終了コードを1にする
process.on('exit', (code) => {
  if (!dbTrouble()) return;
  console.error(`[hop-db-stock] ${dbTrouble()}。見た画面が今の本番と違うおそれがあるので、${code ? 'この結果は当てにしない' : '合格にしない（終了コード 1）'}。10分ほど待ってから、もう一度流す`);
  if (!code) process.exitCode = 1;
});

/** ブラウザの記録（context）に掛ける。ページを開く前に呼ぶ。書き込みも止まるので、本物の保存を確かめる台本には使わない */
export const guardDb = async (ctx) => { await db?.guard(ctx); };
/** ブラウザを使わずにページを読む時。受付が中で倉庫を読む件数を付けてから go を動かす */
export const payDb = (url, go) => (db ? db.pay(url, go) : go());
