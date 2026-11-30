// 推し転：訳の表（public/oshiten/lang/*.js）から、「訳がおかしい所を知らせる」で受付係が数えてよい 行の印 の一覧を作る。
// 印は 見出しの日本語（数字の入る文は型そのもの）から作る短い印で、画面の game.js の trId と同じ作り方（FNV-1a を36進で書いた物）。
// 訳の表に行を足したり言葉を足したりしたら、`node scripts/oshiten-tr-ids.mjs` を流し直す。`--check` を付けると、一覧が古い時に失敗で知らせる（書き換えない）。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const langDir = path.join(root, "public/oshiten/lang");
const out = path.join(root, "functions/_shared/oshitenTrIds.ts");
const trId = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };

const langs = [], ids = new Set(), keys = new Set();
for (const f of fs.readdirSync(langDir).filter((x) => x.endsWith(".js")).sort()) {
  const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(langDir, f), "utf8"), sb);
  const d = sb.window.__DICT; langs.push(f.replace(/\.js$/, ""));
  for (const k of Object.keys(d)) if (k !== "__re" && k !== "__tm") { keys.add(k); ids.add(trId(k)); }
  for (const [re] of d.__re || []) { keys.add(re); ids.add(trId(re)); }
}
// 違う見出しが同じ印になったら、どちらの行か分からなくなるので止める
if (ids.size !== keys.size) { console.error(`印がぶつかった（見出し ${keys.size}・印 ${ids.size}）`); process.exit(1); }
const body = `// このファイルは scripts/oshiten-tr-ids.mjs が作る。手で書き換えない。
// 推し転の「訳がおかしい所を知らせる」で、受付係（/api/oshiten-count）が数えてよい 言葉 と 行の印。
export const OSHITEN_TR_LANGS: ReadonlySet<string> = new Set(${JSON.stringify(langs)});
export const OSHITEN_TR_IDS: ReadonlySet<string> = new Set(${JSON.stringify([...ids].sort())});
`;
if (process.argv.includes("--check")) {
  const cur = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  if (cur !== body) { console.error("oshitenTrIds.ts が訳の表と合っていない。node scripts/oshiten-tr-ids.mjs を流す"); process.exit(1); }
  console.log(`一覧は最新（言葉 ${langs.length}・行 ${ids.size}）`);
} else {
  fs.writeFileSync(out, body);
  console.log(`書いた: 言葉 ${langs.join(",")}・行の印 ${ids.size}（見出し ${keys.size}。ぶつかり無し）`);
}
