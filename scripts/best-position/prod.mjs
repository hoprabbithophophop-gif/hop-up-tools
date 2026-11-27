// 手元の確認用。配る形(dist)を、配信時の決まり(public/_headers の /* の見出し。CSP を含む)を付けて配り、
// 確認用の口なしで、画面のボタンだけで 1曲(等速)→点数→やり直し→動画の保存 まで通す。
// 実行: npm run build の後に node scripts/best-position/prod.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const lines = fs.readFileSync("public/_headers", "utf8").split(/\r?\n/);
const headers = {};
let on = false;
for (const l of lines) {
  if (/^\/\*\s*$/.test(l)) { on = true; continue; }
  if (on && /^\S/.test(l)) break;
  const m = on && l.match(/^\s+([A-Za-z-]+):\s*(.+)$/);
  if (m) headers[m[1]] = m[2];
}
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = path.join("dist", decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = "dist/index.html";
  res.writeHead(200, { ...headers, "Content-Type": types[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(5197);

const out = { csp: (headers["Content-Security-Policy"] || "").slice(0, 60) + "…", errors: [], cspViolations: [] };
const browser = await chromium.launch({ args: process.env.BP_SOFT ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
page.on("pageerror", (e) => out.errors.push(String(e)));
page.on("console", (m) => { const t = m.text(); if (/Content Security Policy|Refused to/i.test(t) && !/googlesyndication|doubleclick|adtrafficquality|google\.com|cloudflareinsights/.test(t)) out.cspViolations.push(t.slice(0, 200)); if (/context/i.test(t)) out.errors.push(t); });
await page.goto("http://localhost:5197/best-position", { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "入場する" }).waitFor({ timeout: 20000 });
out.hookInProd = await page.evaluate(() => typeof window.__bp);
const play = async (quick, label) => {
  await page.getByRole("button", { name: "とばす" }).click({ timeout: 1500 }).catch(() => {});
  await page.getByRole("button", { name: quick }).click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  const t0 = Date.now();
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForTimeout(8000);
  // 指でなぞる・腕を少し上げる・半歩
  const box = await page.locator("canvas").boundingBox();
  await page.mouse.move(box.x + 195, box.y + 300); await page.mouse.down(); await page.mouse.move(box.x + 150, box.y + 320, { steps: 4 }); await page.mouse.up();
  await page.getByRole("button", { name: "半歩 →" }).click();
  await page.screenshot({ path: `scripts/best-position/out/prod-${label}-shoot.png` });
  out[label + "CanvasNotBlank"] = await page.evaluate(() => { const c = document.querySelector("canvas"); const d = document.createElement("canvas"); d.width = 40; d.height = 70; const g = d.getContext("2d"); g.drawImage(c, 0, 0, 40, 70); const px = g.getImageData(0, 0, 40, 70).data; const set = new Set(); for (let i = 0; i < px.length; i += 4) set.add((px[i] >> 4) + "," + (px[i + 1] >> 4) + "," + (px[i + 2] >> 4)); return set.size; });
  await page.getByRole("heading", { name: "同じ並びでの記録" }).waitFor({ timeout: 140000 });
  out[label + "Seconds"] = Math.round((Date.now() - t0) / 100) / 10;
  out[label + "Rows"] = (await page.locator("tbody tr").allInnerTexts()).map((r) => r.replace(/\s+/g, " "));
};
await page.getByRole("button", { name: "入場する" }).click();
await play("正面の後ろ", "run1");
await page.getByRole("button", { name: "同じ並びでやり直す" }).first().click();
await play("上の階", "run2");
await page.screenshot({ path: "scripts/best-position/out/prod-result.png", fullPage: true });
// 動画の保存
await page.getByRole("button", { name: /動画にして保存/ }).click();
const link = page.getByRole("link", { name: "動画を保存する" });
await link.waitFor({ timeout: 130000 });
const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), link.click()]);
const file = await dl.path();
out.download = { name: dl.suggestedFilename(), bytes: fs.statSync(file).size };
console.log(JSON.stringify(out, null, 1));
await browser.close();
server.close();
