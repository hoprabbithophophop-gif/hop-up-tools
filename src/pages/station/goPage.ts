// 駅から別のページへ移る前の下調べ。読めない時は移らずに駅に残る（通信切れで店を押すと、駅ごとエラー画面になっていたため）
import { loadPage } from "@/lib/pagePreload";

/** これより長くかかる時は、うさぎが「いま開けている」と知らせる */
export const GO_WAIT_MS = 400;
/** 返事が来ない時に、あきらめるまで */
const GIVE_UP_MS = 20000;
const PROBE_MS = 10000;

const late = (ms: number) => new Promise<never>((_, no) => window.setTimeout(() => no(new Error("late")), ms));

/** そこに今つながるか。無い（404 など）という返事でも、つながった事になる。相手が壊れている（500番台）時は移れない */
async function reachable(to: string, take = false): Promise<boolean> {
  const stop = new AbortController();
  const t = window.setTimeout(() => stop.abort(), take ? GIVE_UP_MS : PROBE_MS);
  try {
    const r = await fetch(to, { method: take ? "GET" : "HEAD", cache: take ? "reload" : "no-store", signal: stop.signal });
    return r.status < 500;
  } catch {
    return false;
  } finally {
    window.clearTimeout(t);
  }
}

/** 行き先の今の版の、動かす部品の住所（読めなければ null） */
async function mainOf(to: string): Promise<string | null> {
  const stop = new AbortController();
  const t = window.setTimeout(() => stop.abort(), PROBE_MS);
  try {
    const r = await fetch(to, { cache: "no-store", signal: stop.signal });
    if (r.status >= 500) return null;
    const src = new DOMParser().parseFromString(await r.text(), "text/html").querySelector('script[type="module"][src]')?.getAttribute("src");
    return src ? new URL(src, window.location.origin).href : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(t);
  }
}

/** 部品の受け取りで頼んだ物が、今も全部届くか。ブラウザによっては、どの部品が届かなかったかを教えてくれないため、
 *  この画面が先読みを頼んだ部品（奥で使う部品も入っている）を1つずつ取り直す */
async function partsReach(lost?: string): Promise<boolean> {
  const asked = [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"][href]')].map((l) => l.href);
  // もう届いている部品は取り直さない（駅の部品まで取り直すと、遅い回線で時間切れになる）
  const have = new Set(performance.getEntriesByType("resource").filter((e) => (e as PerformanceResourceTiming).decodedBodySize > 0).map((e) => e.name));
  const got = await Promise.all([...new Set(lost ? [lost, ...asked.filter((u) => !have.has(u))] : asked.filter((u) => !have.has(u)))].map((u) => reachable(u, true)));
  return got.every(Boolean);
}

/** open: アプリの中で移れる ／ reload: 住所を開き直して移る ／ fail: 移れない。
 *  アプリの中の部品だけが読めない時（サイトが新しくなって古い部品が無くなった時など）は、住所を開き直せば入れる */
export async function tryPage(to: string, external: boolean): Promise<"open" | "reload" | "fail"> {
  if (external) return (await reachable(to)) ? "reload" : "fail";
  let lost: string | undefined;
  try {
    await Promise.race([loadPage(to), late(GIVE_UP_MS)]);
    return "open";
  } catch (e) {
    // 届かなかった部品の住所（ブラウザの知らせの文に入っている時だけ分かる）
    lost = /https?:\/\/[^\s"')]+/.exec(String((e as Error)?.message ?? ""))?.[0];
  }
  // 住所には届くが部品だけ届かない時に開き直すと、真っ白やエラーの画面になる。開き直して入れる見込みがある時だけ開き直す
  const main = await mainOf(to);
  if (!main || !(await reachable(main))) return "fail";
  const cur = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  // サイトが新しくなっていれば、古い部品が無いのは当たり前。同じ版なら、部品そのものに今届くかを見る
  return main !== cur || (await partsReach(lost)) ? "reload" : "fail";
}
