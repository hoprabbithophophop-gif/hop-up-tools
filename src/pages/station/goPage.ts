// 駅から別のページへ移る前の下調べ。読めない時は移らずに駅に残る（通信切れで店を押すと、駅ごとエラー画面になっていたため）
import { loadPage } from "@/lib/pagePreload";

/** これより長くかかる時は、うさぎが「いま開けている」と知らせる */
export const GO_WAIT_MS = 400;
/** 返事が来ない時に、あきらめるまで */
const GIVE_UP_MS = 20000;
const PROBE_MS = 10000;

const late = (ms: number) => new Promise<never>((_, no) => window.setTimeout(() => no(new Error("late")), ms));

/** そこに今つながるか。無い（404 など）という返事でも、つながった事になる。相手が壊れている（500番台）時は移れない */
async function reachable(to: string): Promise<boolean> {
  const stop = new AbortController();
  const t = window.setTimeout(() => stop.abort(), PROBE_MS);
  try {
    const r = await fetch(to, { method: "HEAD", cache: "no-store", signal: stop.signal });
    return r.status < 500;
  } catch {
    return false;
  } finally {
    window.clearTimeout(t);
  }
}

/** open: アプリの中で移れる ／ reload: 住所を開き直して移る ／ fail: 移れない。
 *  アプリの中の部品だけが読めない時（サイトが新しくなって古い部品が無くなった時など）は、住所を開き直せば入れる */
export async function tryPage(to: string, external: boolean): Promise<"open" | "reload" | "fail"> {
  if (!external) {
    try {
      await Promise.race([loadPage(to), late(GIVE_UP_MS)]);
      return "open";
    } catch {
      /* 下で、つながるかを確かめる */
    }
  }
  if (!(await reachable(to))) return "fail";
  if (external) return "reload";
  // 住所には届くが部品だけ届かない時に開き直すと、真っ白の画面になる。動いている部品の置き場にも届くかを見てから開き直す
  const main = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  return !main || (await reachable(main)) ? "reload" : "fail";
}
