// 「縦に伸ばさない。1画面の中で重ねる」（Hop が固定 2026-12-20）の試作の切り替えと、作り物のデータ。
// 動くのはこの枝の確認用の住所と手元だけ。ほかの住所では、住所の後ろに何を付けても今の形（?an=0）のまま。
// ?an=1 電車を押すと一覧が景色の上に重なって開く ／ ?an=3 電車ごとの隣に電光掲示板、お店側の景色に掲示板 ／ ?an=0 今の形
// ?an=4 1階のホームから見上げる形（電車の間に吊った発車案内・魚眼レンズ風。見比べ用の試作 2026-12-21）
// ?an=5 1階のホームから見上げる形・ゆがめない版（電車が止まる奥行きの違いで大小を作り、払うと入れ替わる。2026-12-22）
// ?an=2（吊った案内。2026-12-21 Hop の言葉でやめた）は 3 として開く
// 倉庫には何も読みに行かない・書かない。メディアと SNS の電車の中身は、見本の文だけで作る。

import type { Narabe } from "./narabe";

export const PREVIEW_HOSTS = ["feature-station-top.hop-up-tools.pages.dev", "localhost", "127.0.0.1"];
// 印を付けて開いた形を、そのブラウザのタブの中だけ覚える（アプリの中の「←」で戻っても同じ形で開くように）
const KEY_AN = "hut-station-an";
const KEY_NARABE = "hut-station-narabe";

export type AnMode = 0 | 1 | 3 | 4 | 5;

const parseAn = (v: string | null): AnMode | null => (v === "0" ? 0 : v === "1" ? 1 : v === "2" || v === "3" ? 3 : v === "4" ? 4 : v === "5" ? 5 : null);

/** 確認用の住所と手元だけで切り替わる。それ以外の住所では、いつも 0。
 *  印が無い時は、そのタブで前に付けた印、それも無ければ localhost と確認用の住所は 3、127.0.0.1 は 0
 *  （事前描画の写しの台本と機械の検査は 127.0.0.1 で開くので、印なしでは今の形を写す） */
export function anMode(): AnMode {
  if (typeof window === "undefined") return 0;
  const host = window.location.hostname;
  if (!PREVIEW_HOSTS.includes(host)) return 0;
  const given = parseAn(new URLSearchParams(window.location.search).get("an"));
  if (given !== null) {
    try {
      window.sessionStorage.setItem(KEY_AN, String(given));
    } catch {
      /* 覚えられない端末では覚えない */
    }
    return given;
  }
  let saved: AnMode | null = null;
  try {
    saved = parseAn(window.sessionStorage.getItem(KEY_AN));
  } catch {
    /* 読めない端末では覚えていない扱い */
  }
  if (saved !== null) return saved;
  return host === "127.0.0.1" ? 0 : 3;
}

/** ?an=3 の見比べの印（確認用の住所と手元だけ。住所の後ろの &tonari= &mise=）。
 *  tonari: 電光掲示板の「隣」の置き方 1=頭上（電車の真上に立つ） 2=脇（電車の横に立つ。停める位置を段にずらす） 3=足元（4本を横一列に停め、手前に並べる）
 *  mise: お店側の掲示板の置き方 1=店の上の壁 2=店の並びの端 3=店の手前の床 4=店の横（掲示板は右の壁、店は左に寄せる） */
export type Tonari = 1 | 2 | 3;
export type Mise = 1 | 2 | 3 | 4;
function pick<T extends number>(key: string, allowed: T[], fallback: T): T {
  if (typeof window === "undefined") return fallback;
  // 印が無い・空の時は、数に直す前に既定へ落とす（Number(null) と Number("") は 0 になるため）
  const raw = new URLSearchParams(window.location.search).get(key);
  if (raw === null || raw.trim() === "") return fallback;
  const v = Number(raw);
  return (allowed as number[]).includes(v) ? (v as T) : fallback;
}
export const tonariMode = (): Tonari => pick<Tonari>("tonari", [1, 2, 3], 2);
/** ?an=4 の見比べの印（確認用の住所と手元だけ）。
 *  tsuri: 間に吊った発車案内の見せ方 1=電車1本に1台（その電車のすぐ横に吊る） 2=ホーム1つに1台（左右の電車の分を番線ごとに分けて出す）
 *  mejirushi: 確かめ用の目印の点（電車の中心と吊り位置）を重ねる */
export type Tsuri = 1 | 2;
export const tsuriMode = (): Tsuri => pick<Tsuri>("tsuri", [1, 2], 1);
export const mejirushiMode = (): boolean => pick<0 | 1>("mejirushi", [0, 1], 0) === 1;
/** ?an=5 の並べ方（確認用の住所と手元だけ）。&narabe=1 線路のまま ／ 2 入れ替わる・中央を寄せる ／ 3 入れ替わる・中央を真ん中。既定は【仮】1。
 *  印を付けて開いた並べ方は、?an= と同じようにそのタブの中だけ覚える */
export function narabeMode(): Narabe {
  if (typeof window === "undefined" || !PREVIEW_HOSTS.includes(window.location.hostname)) return 1;
  const read = (v: string | null): Narabe | null => (v === "1" ? 1 : v === "2" ? 2 : v === "3" ? 3 : null);
  const given = read(new URLSearchParams(window.location.search).get("narabe"));
  try {
    if (given !== null) window.sessionStorage.setItem(KEY_NARABE, String(given));
    else return read(window.sessionStorage.getItem(KEY_NARABE)) ?? 1;
  } catch {
    /* 覚えられない端末では覚えない */
  }
  return given ?? 1;
}
/** ?an=5 のお店側の見比べ（確認用の住所と手元だけ）。&omise=1 掲示板も払って出てくる物の1つ ／ 2 奥の横一列から主役だけ手前へ・掲示板は壁 ／ 3 通りを横へ歩く・掲示板は壁。
 *  印が無い時は形3（2026-12-24 Hop の決定）。前のお店側は &omise=0。印を付けて開いた形は、そのタブの中だけ覚える */
export type Omise = 1 | 2 | 3;
const KEY_OMISE = "hut-station-omise";
export function omiseMode(): 0 | Omise {
  if (typeof window === "undefined" || !PREVIEW_HOSTS.includes(window.location.hostname)) return 0;
  const read = (v: string | null): 0 | Omise | null => (v === "0" ? 0 : v === "1" ? 1 : v === "2" ? 2 : v === "3" ? 3 : null);
  const given = read(new URLSearchParams(window.location.search).get("omise"));
  try {
    if (given === null) return read(window.sessionStorage.getItem(KEY_OMISE)) ?? 3;
    window.sessionStorage.setItem(KEY_OMISE, String(given));
  } catch {
    /* 覚えられない端末では覚えない */
  }
  return given ?? 3;
}
/** 住所に &omise=1〜3 がある時は、最初からお店側を向いて開く */
export const omiseGiven = (): boolean => omiseMode() !== 0 && /[?&]omise=[123]/.test(window.location.search);
export const miseMode = (): Mise => pick<Mise>("mise", [1, 2, 3, 4], 1);
/** 住所に読める &mise= がある時は、その形に固定する。無い時は、画面の大きさで成り立つ置き方を自動で選ぶ（plateLayout.ts の backFits） */
export const miseGiven = (): boolean => pick<0 | Mise>("mise", [1, 2, 3, 4], 0) !== 0;
/** ?an=4 の見比べ用: &iki=2（階段を上がってから振り向く）・&iki=3（横へ歩いてから振り向く）。既定は 1（その場で振り向く） */
export const ikiMode = (): 1 | 2 | 3 => {
  if (typeof window === "undefined") return 1;
  const v = new URLSearchParams(window.location.search).get("iki");
  return v === "2" ? 2 : v === "3" ? 3 : 1;
};
/** ?an=4 の見比べ用: &waki=ten で脇の発車案内を色の点と印だけにする */
export const wakiMode = (): boolean => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("waki") === "ten";
/** zentai: 「全体」の印の直し案（layers.tsx の Zentai）。nige: 電光掲示板が読めない時の逃げ道（layers.tsx の Nige） */
export const zentaiMode = (): 0 | 1 | 2 => pick<0 | 1 | 2>("zentai", [0, 1, 2], 1);
/** 逃げ道は数字を並べると重ねて試せる（例 &nige=14 は2行に減らす＋一言を隠す） */
export const nigeMode = (): number[] => {
  if (typeof window === "undefined") return [];
  const v = new URLSearchParams(window.location.search).get("nige") ?? "";
  return [...new Set([...v].map(Number).filter((n) => n >= 1 && n <= 5))].sort();
};

/** 住所に &tonari= も &nige= も無い時は、画面の大きさで成り立つ置き方を自動で選ぶ（plateLayout.ts の pickAuto） */
export const autoBoards = (): boolean => {
  if (typeof window === "undefined") return true;
  const q = new URLSearchParams(window.location.search);
  // 読めない値（&tonari=9 や &nige=0 など）は、印が無いのと同じに扱う
  const t = q.get("tonari");
  const okT = t !== null && t.trim() !== "" && [1, 2, 3].includes(Number(t));
  return !okT && nigeMode().length === 0;
};

/** メディアと SNS の電車の1行（見本） */
export interface MiniItem {
  id: string;
  /** メディア: 放送日・発売日。SNS: 更新した時刻 */
  at: number;
  enteredAt: number;
  /** メディア: テレビ・ラジオ・雑誌。SNS: ブログ・日記 */
  kind: string;
  /** メディア: 放送局・出版社。SNS: ブログの名前 */
  source: string;
  group: string;
  /** SNS の書いた人（メディアは名前を持たない） */
  name?: string;
  url: string | null;
}

const H = 3600000;
const D = 24 * H;
// 見本の時刻は、日本時間の毎朝5時を区切りにして作る（その日のうちは開き直しても同じ時刻なので、見た新着は点き直さない。
// 次の朝5時を過ぎると、見本が新しく入った扱いになって1回だけ点く）。DAY0 はその日の0時
// 放送の日の基準（day0）は今の時刻のその日の0時から作り、入った時刻（新着の判定）だけを朝5時の区切り（base）から作る
// fixed=false は ?an=1 用で、前のまま（day0 は区切りの5時間前。?an=1 の見え方を変えない）
function mihonClock(fixed = true, now = Date.now()): { base: number; day0: number } {
  const day0 = Math.floor((now + 9 * H) / D) * D - 9 * H;
  const base = day0 + 5 * H <= now ? day0 + 5 * H : day0 + 5 * H - D;
  return { base, day0: fixed ? day0 : base - 5 * H };
}
/** 入った時刻: 区切りから5時間以内に入った見本は、区切りの時刻ちょうどに入った扱い（4時台に見た人にも、次の朝5時に新着が点くように） */
const enteredOf = (base: number, ago: number, fixed: boolean) => (fixed && ago < 5 ? base : base - ago * H);

/** メディアの電車の見本（近い順）。番組名は出さない決まり（decisions.md 12-19）なので、日付・種類・放送局・グループだけ */
export function mihonMedia(fixed = true): MiniItem[] {
  const { base: MIHON_BASE, day0: DAY0 } = mihonClock(fixed);
  const rows: [number, number, string, string, string, number][] = [
    // 何日後, 何時, 種類, 放送局・出版社, グループ, 入ったのは何時間前
    [0, 23, "テレビ", "見本テレビ", "BEYOOOOONDS", 2],
    [1, 1, "ラジオ", "見本ラジオ", "モーニング娘。", 30],
    [2, 19, "テレビ", "見本ケーブル", "アンジュルム", 50],
    [3, 0, "雑誌", "見本出版", "BEYOOOOONDS", 4],
    [5, 21, "ラジオ", "見本FM", "Juice=Juice", 80],
    [6, 0, "雑誌", "見本書房", "つばきファクトリー", 90],
    [8, 22, "テレビ", "見本テレビ", "OCHA NORMA", 100],
    [10, 18, "ラジオ", "見本ラジオ", "ロージークロニクル", 110],
    [12, 0, "雑誌", "見本出版", "モーニング娘。", 120],
  ];
  return rows.map(([d, h, kind, source, group, ago], i) => ({
    id: `m${i}`,
    at: DAY0 + d * D + h * H,
    enteredAt: enteredOf(MIHON_BASE, ago, fixed),
    kind,
    source,
    group,
    url: null,
  }));
}

/** SNS の電車の見本（新しい順）。アメブロと研修生の日記の2つ（decisions.md 12-20）。書いた人は架空の名前（実在のメンバーの名前を借りない） */
export function mihonSns(fixed = true): MiniItem[] {
  const { base: MIHON_BASE } = mihonClock(fixed);
  const rows: [number, string, string, string, string][] = [
    // 何時間前, 種類, ブログの名前, グループ, 書いた人
    [1, "ブログ", "見本のブログ", "BEYOOOOONDS", "見本メンバーA"],
    [3, "ブログ", "見本のブログ", "モーニング娘。", "見本メンバーB"],
    [7, "日記", "リハーサル日記（見本）", "ハロプロ研修生", "見本メンバーC"],
    [20, "ブログ", "見本のブログ", "アンジュルム", "見本メンバーD"],
    [30, "ブログ", "見本のブログ", "BEYOOOOONDS", "見本メンバーE"],
    [44, "ブログ", "見本のブログ", "Juice=Juice", "見本メンバーF"],
    [60, "日記", "リハーサル日記（見本）", "ハロプロ研修生", "見本メンバーG"],
    [72, "ブログ", "見本のブログ", "つばきファクトリー", "見本メンバーH"],
  ];
  return rows.map(([ago, kind, source, group, name], i) => ({
    id: `s${i}`,
    at: MIHON_BASE - ago * H,
    enteredAt: enteredOf(MIHON_BASE, ago, fixed),
    kind,
    source,
    group,
    name,
    url: null,
  }));
}

/** 期限間近: 2日以内の締切（発車案内の時刻の色を変える決まりと同じ。decisions.md 12-18） */
export const NEAR_MS = 2 * D;

/** ?an=3 の確認用の住所と手元だけの、見本のお知らせ1件（掲示板と「後ろ」の札の新着の印を確かめるため。中身は出さない） */
export function mihonNewsAt(fixed = true): number {
  // ?an=3 は区切りちょうどに入った扱い（4時台に見た人にも次の朝5時に点く）。?an=1 は前のまま区切りの1時間前
  return fixed ? mihonClock().base : mihonClock(false).base - H;
}
