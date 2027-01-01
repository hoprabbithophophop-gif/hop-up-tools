// 推し転：セリフの一覧（docs/oshiten/セリフ一覧.md）を public/oshiten/lines.js から作る。
//   node scripts/oshiten-lines-list.mjs <書き出す先>   （先を書かなければ画面に出す）
//   node scripts/oshiten-lines-list.mjs --check        言葉ごとの訳の抜けを調べる（抜けがあれば失敗で知らせる）
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (f) => { const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(root, "public/oshiten", f), "utf8"), sb); return sb.window; };
const L = load("lines.js").__LINES;
// 1日3部のセリフ（day-lines.js）。訳の抜けを調べる時は、画面に出ない名前や札を除いた、日本語の文を全部拾う
const D = load("day-lines.js").__DAYLINES;
const TONES = new Set(["軽", "ネタ", "深", "静", "推し", "CD", "感謝", "遠征", "記念"]);
const dayText = (o) => typeof o === "string" ? (/[぀-ヿ一-鿿]/.test(o) && !TONES.has(o) ? [o] : []) : o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => (k === "FRIENDPOS" ? [] : dayText(v))) : [];
const all = [...Object.values(L.SAY).flat(), ...L.NEW, ...L.GRP, ...L.REP, ...L.ASK.flatMap((x) => [x.q, ...x.a]), ...L.DRIFT.flatMap((x) => [x.b, x.t]), ...L.SLIP.flatMap((x) => [x.q, x.f]), ...Object.values(L.MORE), ...L.STALL.flatMap((x) => [x.a, x.b])];
if (process.argv[2] === "--check") {
  let bad = 0;
  const say = [...Object.values(L.SAY).flat(), ...L.NEW, ...L.GRP, ...L.REP, ...L.ASK.map((x) => x.q), ...L.DRIFT.map((x) => x.b), ...L.SLIP.map((x) => x.q), ...L.STALL.map((x) => x.a)];
  if (new Set(say).size !== say.length) { console.error("同じセリフが2回入っている"); bad++; }
  for (const k of Object.keys(L.MORE)) if (!L.SAY.ネタ.includes(k)) { console.error("続きの元のセリフが無い: " + k); bad++; }
  for (const f of ["en", "ko", "th", "tw"]) {
    const d = load(`lang/${f}.js`).__DICT, miss = [...new Set([...all, ...dayText(D)])].filter((x) => !d[x]);
    if (miss.length) { bad++; console.error(`${f}: 訳が無い ${miss.length}件\n  ` + miss.join("\n  ")); }
  }
  if (bad) process.exit(1);
  console.log(`セリフ ${say.length}種類と、1日3部の文 ${new Set(dayText(D)).size}。4つの言葉とも訳の抜けなし`);
} else {
  const n = { say: Object.values(L.SAY).flat().length };
  const total = n.say + L.NEW.length + L.GRP.length + L.REP.length + L.ASK.length + L.DRIFT.length + L.SLIP.length + L.STALL.length;
  const o = [`# 推し転のセリフ一覧（${total}種類）`, "", "元の表は public/oshiten/lines.js。「こんなこと言わん」と思う行を消せば、CC がゲームから外す。消さなくてもこのまま進める。", ""];
  const li = (h, a) => o.push(`## ${h}（${a.length}）`, "", ...a.map((x) => `- ${x}`), "");
  li("聞いてくる人", L.ASK.map((x) => `${x.q}　→ 答えの札: ${x.a.join("／")}`));
  li("足が勝手に進む人", L.DRIFT.map((x) => `${x.b}　→ 流れていく時: ${x.t}`));
  li("口がすべった人", L.SLIP.map((x) => `${x.q}　→ ノリで拾えた時の続き: ${x.f}${x.r ? "（めったに出ない）" : ""}`));
  li("立ち止まる人", L.STALL.map((x) => `${x.a}　→ 返そうとしても: ${x.b}`));
  for (const [k, a] of Object.entries(L.SAY)) li(`ふつうに話しかけてくる人・${k}`, a.map((x) => x + (L.MORE[x] ? `　→ ノリで拾えた時にたまに聞ける続き: ${L.MORE[x]}` : "")));
  li("初めて来た人", L.NEW); li("友達と来た人", L.GRP); li("並び直してきた人", L.REP);
  if (process.argv[2]) { fs.writeFileSync(process.argv[2], o.join("\n")); console.log(`書いた: ${total}種類`); } else console.log(o.join("\n"));
}
