// 住所の一覧を src/App.tsx の ROUTES から、その場で読み取る。
// 一覧を別に手で持たないのは、ROUTES に住所を足した時に、こちらの足し忘れで実在のページが 404 になるのを防ぐため
// （直下に 404.html を置くと、ファイルの無い住所はすべて 404 になる。2026-03-27〜09-20 に実際に起きた）。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** ROUTES の path を全部（書かれた順に）返す */
export function readRoutePaths() {
  const src = readFileSync(join(ROOT, "src", "App.tsx"), "utf8");
  const block = src.match(/const ROUTES[\s\S]*?\n\];/);
  if (!block) throw new Error("src/App.tsx の ROUTES が見つからない");
  const paths = [...block[0].matchAll(/\{\s*path:\s*"([^"]+)"/g)].map((m) => m[1]);
  if (paths.length < 5) throw new Error(`ROUTES の読み取りが少なすぎる（${paths.length}件）`);
  return paths;
}

/** 決まった形の住所（: も * も無い物） */
export function staticRoutes() {
  return readRoutePaths().filter((p) => !p.includes(":") && !p.includes("*"));
}

/** 札の入る住所（:id など） */
export function dynamicRoutes() {
  return readRoutePaths().filter((p) => p.includes(":"));
}

/** 住所 → 出来上がり（dist）の中のファイル名。"/" は index.html、ほかは「住所.html」（末尾に / を付ける転送を避けるため、フォルダ/index.html にしない） */
export function fileForRoute(route) {
  return route === "/" ? "index.html" : `${route.slice(1)}.html`;
}

/** 写しの記録に入れる「画面のプログラムの指紋」の欄の名前 */
export const SOURCE_HASH_KEY = "__source_hash__";

/** src/ と index.html の中身から作る指紋。写しを撮った時と今で違えば、写しが古い見込み。
 *  改行の違い（Windows の CRLF と、組み立て場所の LF）で指紋が変わらないよう、改行をそろえてから数える */
export function sourceHash() {
  const h = createHash("sha256");
  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(join(ROOT, "src"));
  files.push(join(ROOT, "index.html"));
  for (const f of files.map((f) => relative(ROOT, f).split("\\").join("/")).sort()) {
    h.update(f + "\0");
    const buf = readFileSync(join(ROOT, f));
    const text = /\.(png|jpe?g|gif|webp|woff2?|ttf|mp3|mp4|ico)$/i.test(f) ? buf : Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n"));
    h.update(text);
    h.update("\0");
  }
  return h.digest("hex").slice(0, 16);
}
