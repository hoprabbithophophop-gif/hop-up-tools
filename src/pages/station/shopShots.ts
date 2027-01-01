// 店のショーウィンドウに映す、道具を遊んでいる時の画面の写真の置き場所（key は copy.ts の SHOPS の key）。
// 撮り方: YouTube の映像は写さず灰色の面に置き換えて撮った（public/station/shops/、280×400 の webp）
import { SHOPS } from "./copy";

export const SHOP_SHOTS: Record<string, string> = {
  oshiten: "/station/shops/oshiten.webp",
  "hi-tension": "/station/shops/hi-tension.webp",
  "hai-to-diamond": "/station/shops/hai-to-diamond.webp",
  "arigato-beat": "/station/shops/arigato-beat.webp",
  crossword: "/station/shops/crossword.webp",
  "the-ballad": "/station/shops/the-ballad.webp",
};

/** 立体の店は塗装色（SHOPS の paint）で見分けているので、色から写真の URL を引く */
export const SHOP_SHOT_BY_PAINT: Record<string, string> = Object.fromEntries(
  SHOPS.filter((s) => SHOP_SHOTS[s.key]).map((s) => [s.paint.toLowerCase(), SHOP_SHOTS[s.key]]),
);

// ショーウィンドウの写真：画像は店ごとに1回だけ取る。取れなければ null（今の看板のまま）
const shotImages = new Map<string, Promise<HTMLImageElement | null>>();
export function loadShot(url: string): Promise<HTMLImageElement | null> {
  let p = shotImages.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    shotImages.set(url, p);
  }
  return p;
}
