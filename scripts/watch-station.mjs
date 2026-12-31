// 本番のトップ（駅）を開き、電車の棚の返事（station_feed）が新しいかを見る見張り。GitHub Actions から毎日1回動かす。鍵は要らない。
// 集める係が失敗した時は係が自分で知らせる。ここは、係ごと・時計ごと止まって何も知らせが来ない時に気づくための2つ目。
// 自分で止めた出どころ（stopped）は異常にしない。異常なら終了コード1（Actions の失敗通知が飛ぶ）。
import { chromium } from '@playwright/test';

const URL_ = process.env.STATION_URL || 'https://hop-up.dev/';
const OLD_MS = 20 * 3600e3; // 朝5〜6時台に取れるはずの物が、その朝に抜けたら気づく長さ（見張りは7時台）

export function judge(feed, now = Date.now()) {
  if (!feed || feed.v !== 1 || !Array.isArray(feed.sources)) return ['棚の返事の形が違う'];
  return ['hp', 'blog', 'diary'].flatMap((key) => {
    const s = feed.sources.find((x) => x.key === key);
    if (!s) return [`${key}: 棚に無い`];
    if (s.state === 'stopped') return [];
    const at = Date.parse(s.ok_at);
    if (now - at < OLD_MS && now - Date.parse(s.partial_since ?? '') > 7 * 86400e3) return [`${key}: 一部だけ取れない日が1週間続いている`];
    return now - at < OLD_MS ? [] : [`${key}: 最後に取れたのは ${s.ok_at ?? '一度も無い'}`];
  });
}

async function notify(text) {
  const hook = process.env.DISCORD_WEBHOOK_URL;
  if (!hook) return;
  await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: text }) }).catch((e) => console.log('知らせを送れなかった:', e.message));
}

if (process.argv[1]?.endsWith('watch-station.mjs')) {
  const browser = await chromium.launch();
  let bad;
  try {
    const page = await browser.newPage();
    const reply = page.waitForResponse((r) => r.url().includes('/rpc/station_feed') && r.request().method() !== 'OPTIONS', { timeout: 45000 });
    reply.catch(() => {});
    await page.goto(URL_, { timeout: 45000 });
    const r = await reply;
    bad = r.ok() ? judge(await r.json()) : [`棚の返事が ${r.status()}`];
  } catch (e) {
    bad = ['トップを開けないか、棚を読みに行っていない: ' + String(e.message).split('\n')[0]];
  } finally {
    await browser.close();
  }
  if (bad.length) {
    const msg = `駅の電車の見張り: ${bad.join(' / ')}`;
    console.error(msg);
    await notify(msg);
    process.exitCode = 1;
  } else console.log('合');
}
