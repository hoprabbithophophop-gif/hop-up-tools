// 「縦に伸ばさない。1画面の中で重ねる」（Hop が固定 2026-12-20）の試作の切り替えと、作り物のデータ。
// 動くのはこの枝の確認用の住所と手元だけ。ほかの住所では、住所の後ろに何を付けても今の形（?an=0）のまま。
// ?an=1 電車を押すと一覧が景色の上に重なって開く ／ ?an=2 その上に、4本分を重ねた発車案内を景色の中に吊る ／ ?an=0 今の形
// 倉庫には何も読みに行かない・書かない。メディアと SNS の電車の中身は、見本の文だけで作る。
import type { Member } from "./data";

const PREVIEW_HOSTS = ["feature-station-top.hop-up-tools.pages.dev", "localhost", "127.0.0.1"];

export type AnMode = 0 | 1 | 2;

/** 確認用の住所と手元では、印が無い時は ?an=1 と同じ。それ以外の住所では、いつも 0 */
export function anMode(): AnMode {
  if (typeof window === "undefined") return 0;
  if (!PREVIEW_HOSTS.includes(window.location.hostname)) return 0;
  const v = new URLSearchParams(window.location.search).get("an");
  if (v === "0") return 0;
  if (v === "2") return 2;
  return 1;
}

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
const at = (base: number, days: number, h: number, m = 0) => {
  const d = new Date(base + days * D);
  d.setHours(h, m, 0, 0);
  return d.getTime();
};

/** メディアの電車の見本（近い順）。番組名は出さない決まり（decisions.md 12-19）なので、日付・種類・放送局・グループだけ */
export function mihonMedia(now: number): MiniItem[] {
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
    at: at(now, d, h),
    enteredAt: now - ago * H,
    kind,
    source,
    group,
    url: null,
  }));
}

/** SNS の電車の見本（新しい順）。アメブロと研修生の日記の2つ（decisions.md 12-20）。書いた人の名前は名簿から借りる */
export function mihonSns(now: number, members: Member[]): MiniItem[] {
  const pick = (g: string, i: number) => members.filter((m) => m.group === g && m.active)[i]?.name;
  const rows: [number, string, string, string, string | undefined][] = [
    // 何時間前, 種類, ブログの名前, グループ, 書いた人
    [1, "ブログ", "見本のブログ", "BEYOOOOONDS", pick("BEYOOOOONDS", 2)],
    [3, "ブログ", "見本のブログ", "モーニング娘。", pick("モーニング娘。", 0)],
    [7, "日記", "リハーサル日記（見本）", "ハロプロ研修生", pick("ハロプロ研修生", 0)],
    [20, "ブログ", "見本のブログ", "アンジュルム", pick("アンジュルム", 1)],
    [30, "ブログ", "見本のブログ", "BEYOOOOONDS", pick("BEYOOOOONDS", 0)],
    [44, "ブログ", "見本のブログ", "Juice=Juice", pick("Juice=Juice", 0)],
    [60, "日記", "リハーサル日記（見本）", "ハロプロ研修生", pick("ハロプロ研修生", 1)],
    [72, "ブログ", "見本のブログ", "つばきファクトリー", pick("つばきファクトリー", 0)],
  ];
  return rows.map(([ago, kind, source, group, name], i) => ({
    id: `s${i}`,
    at: now - ago * H,
    enteredAt: now - ago * H,
    kind,
    source,
    group,
    name,
    url: null,
  }));
}

/** 期限間近: 2日以内の締切（発車案内の時刻の色を変える決まりと同じ。decisions.md 12-18） */
export const NEAR_MS = 2 * D;
