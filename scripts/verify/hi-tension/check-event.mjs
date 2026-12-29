// スペシャル回の入口を、時計をずらして確かめる（2026-12-11 平井さん回の名簿漏れの再発防止）。
// 使い方: node scripts/verify/hi-tension/check-event.mjs <回の名前> [住所]
//   例: node scripts/verify/hi-tension/check-event.mjs hirai_bd_2026 https://feature-xxx.hop-up-tools.pages.dev
//   住所を省くと本番（https://hop-up-tools.pages.dev）。
// 見ること（一覧 docs/hi-tension-special-event-checklist.md の 1・4・5・6）:
//   - 始まりの5秒前はふだんの入口、5秒後はその回の入口
//   - 終わりの1秒前はその回、終わりちょうどはふだんの入口
//   - 終わったあと、設定の一番下にその回の印が出て、押すとその回に入れる
//   - 💗の列から入れる期限の1秒前は印が出て、期限ちょうどで消える
//   - 告知に使う住所（/hi-tension）が開ける
// 回の日付と名前は src/pages/hi-tension/events.ts から読む。1つでも「落ち」があれば終わりの値が1になる。
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('@playwright/test');

const key = process.argv[2];
const BASE = (process.argv[3] || 'https://hop-up-tools.pages.dev').replace(/\/$/, '');
if (!key) { console.error('回の名前を渡してください（例: hirai_bd_2026）'); process.exit(2); }

const src = readFileSync(path.join(root, 'src/pages/hi-tension/events.ts'), 'utf8');
const at = src.indexOf(`key: "${key}"`);
if (at < 0) { console.error(`events.ts に ${key} が無い`); process.exit(2); }
const block = src.slice(at, src.indexOf('\n  },', at));
const pick = (name) => block.match(new RegExp(`${name}: "([^"]+)"`))?.[1] ?? null;
const ev = { title: pick('title'), start: pick('start'), end: pick('end'), joinableUntil: pick('joinableUntil') };
console.log('回:', key, JSON.stringify(ev));

const shift = (iso, sec) => new Date(Date.parse(iso) + sec * 1000);
let failed = 0;
const judge = (ok, label) => { console.log(`${ok ? '通過' : '落ち'}: ${label}`); if (!ok) failed++; };

const b = await chromium.launch();
async function open(time) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 667 } });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(time);
  const res = await p.goto(BASE + '/hi-tension', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  const inEvent = await p.evaluate((t) => document.body.innerText.includes(t), ev.title);
  return { ctx, p, inEvent, status: res?.status() };
}
async function heartLabels(p) {
  await p.getByRole('button', { name: '設定' }).first().click({ timeout: 5000 });
  await p.waitForTimeout(800);
  return p.evaluate(() => [...document.querySelectorAll('button[aria-label$="を見る"]')].map((x) => x.getAttribute('aria-label')));
}

// 告知の住所と、始まりの前後
{
  const r = await open(shift(ev.start, 5));
  judge(r.status === 200, `告知の住所 ${BASE}/hi-tension が開ける（返事 ${r.status}）`);
  judge(r.inEvent, '始まりの5秒後はその回の入口');
  await r.ctx.close();
}
{
  const r = await open(shift(ev.start, -5));
  judge(!r.inEvent, '始まりの5秒前はふだんの入口');
  await r.ctx.close();
}
// 終わりの前後
{
  const r = await open(shift(ev.end, -1));
  judge(r.inEvent, '終わりの1秒前はその回の入口');
  await r.ctx.close();
}
{
  const r = await open(shift(ev.end, 0));
  judge(!r.inEvent, '終わりちょうどはふだんの入口');
  // 終わったあと、設定の一番下の印から入れる
  const labels = await heartLabels(r.p);
  const label = `${ev.title}を見る`;
  judge(labels.includes(label), '終わったあと、設定の一番下にその回の印が出る');
  if (labels.includes(label)) {
    await r.p.getByRole('button', { name: label }).click();
    await r.p.waitForTimeout(1500);
    const entered = await r.p.evaluate((t) => document.body.innerText.includes(t), ev.title);
    judge(entered, '印を押すとその回に入れる');
  }
  await r.ctx.close();
}
// 💗の列から入れる期限の前後
if (ev.joinableUntil) {
  for (const [sec, want, label] of [[-1, true, '期限の1秒前は印が出る'], [0, false, '期限ちょうどで印が消える']]) {
    const r = await open(shift(ev.joinableUntil, sec));
    const labels = await heartLabels(r.p);
    judge(labels.includes(`${ev.title}を見る`) === want, label);
    await r.ctx.close();
  }
}
await b.close();
console.log(failed ? `落ち ${failed} 件。公開しない。` : 'すべて通過');
process.exit(failed ? 1 : 0);
