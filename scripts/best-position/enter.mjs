// 手元の確認用の共通の手順。入場(並ぶ→歩く→決める)を通って撮影を始めるところまで。
// standQuick: 開発時の確認用の口を使って、昔の「いちばん前の空き」などと同じ場所へすぐ立つ。
// standByUi : 確認用の口が無い配る形でも、画面のボタンと床を押す操作だけで立つ。
export async function standQuick(page, kind) {
  await page.waitForFunction(() => window.__bp?.page?.phase === "entry" && window.__bp?.entry);
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__bp.entry.skip());
  await page.waitForFunction(() => window.__bp.entry.state().phase === "walk");
  const id = await page.evaluate((k) => {
    const spots = window.__bp.page.spots, list = window.__bp.page.selectable.map((i) => spots[i]);
    const fl = list.filter((s) => s.zone === "floor");
    let s;
    if (k === "正面の後ろ") s = fl.sort((a, b) => (b.row - a.row) * 2 + Math.abs(a.x) - Math.abs(b.x))[0];
    else if (k === "いちばん前の空き") s = fl.sort((a, b) => (a.row - b.row) * 2 + Math.abs(a.x) - Math.abs(b.x))[0];
    else { const z = k === "ステージ横" ? "side" : "upper"; s = list.filter((x) => x.zone === z).sort((a, b) => Math.abs(a.x) + Math.abs(a.z + 0.5) - Math.abs(b.x) - Math.abs(b.z + 0.5))[0]; }
    return s.id;
  }, kind);
  await page.evaluate((i) => window.__bp.entry.standAt(i), id);
  await page.getByRole("button", { name: "ここに立つ" }).click();
  return id;
}

export async function standByUi(page, kind) {
  const ff = page.getByRole("button", { name: "自分の番まで早送り" });
  if (await ff.isVisible().catch(() => false)) await ff.click();
  await page.getByText("床を押すと、そこまで歩く").waitFor({ timeout: 15000 });
  if (kind === "上の階" || kind === "ステージ横") {
    await page.getByRole("button", { name: kind + "へ" }).click();
  } else {
    const box = await page.locator("canvas").boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * (kind === "いちばん前の空き" ? 0.5 : 0.75));
  }
  await page.getByRole("button", { name: "ここに立つ" }).click({ timeout: 20000 });
}
