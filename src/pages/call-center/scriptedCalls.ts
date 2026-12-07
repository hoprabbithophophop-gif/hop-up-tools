/**
 * 「先にコールの文字を並べておき、叩いた順に1音ずつ付ける」採譜のための台本。
 *
 * 台本がある曲では、置く画面で！を叩くたびに、次の音が自動で付く。
 * 採譜する人は文字を打たずに、動画に合わせて叩くだけでよい。
 *
 * 割り方は吹き出しと同じ splitMora（小さい「ゃゅょっ」と伸ばす「ー」は前の音にくっつく）。
 * 機械の見当と実際の声が違う所は、reading に「・」を入れれば、そこで切れる。
 */
import { splitMora } from "./callBubbles";

export type ScriptCall = {
  /** 画面に出すコールの文字（漢字まじりのまま） */
  text: string;
  /** 音に割るための読み */
  reading: string;
};

export type ScriptUnit = {
  /** 1回叩くぶんの音 */
  text: string;
  /** 何番目のコールか（0から） */
  callIndex: number;
  /** そのコールの中で何番目の音か（0から） */
  unitIndex: number;
};

const SCRIPTS: Record<string, ScriptCall[]> = {
  // WORKER讃歌（BEYOOOOONDS）。11か所のコール。文字は Hop の指示（2026-12-07）の順のまま
  "worker-sanka": [
    { text: "あせ", reading: "あせ" },
    { text: "スポーツ", reading: "スポーツ" },
    { text: "まもる", reading: "まもる" },
    { text: "楽しませる", reading: "たのしませる" },
    { text: "みちびく", reading: "みちびく" },
    { text: "運ぶ", reading: "はこぶ" },
    { text: "つくる", reading: "つくる" },
    { text: "組み立てる", reading: "くみたてる" },
    { text: "こわす", reading: "こわす" },
    { text: "さがす", reading: "さがす" },
    { text: "応援してる", reading: "おうえんしてる" },
  ],
};

export function getScriptCalls(slug: string): ScriptCall[] | null {
  return SCRIPTS[slug] ?? null;
}

/** 台本を、1回叩くぶんずつの音の並びにする。台本の無い曲は null */
export function getScriptUnits(slug: string): ScriptUnit[] | null {
  const calls = getScriptCalls(slug);
  if (!calls) return null;
  const out: ScriptUnit[] = [];
  calls.forEach((c, callIndex) => {
    splitMora(c.reading).forEach((text, unitIndex) => out.push({ text, callIndex, unitIndex }));
  });
  return out;
}

/**
 * コールの途中で、前の！からこれより長く空いたら、そのコールの残りを飛ばして次のコールへ進む秒数【仮】。
 * WORKER讃歌ではコールが間を置かずに続く（Hop の採譜 2026-12-07: コールの切れ目も0.7秒以下）ので、
 * 「空いたら次へ」だけで進めると先へ進めない。コールの音を叩き終えたら、空かなくても次へ進む。
 */
export const NEXT_CALL_GAP_SEC = 1.0;

/**
 * 叩いた！に、時刻の早い順で台本の音を付け直す。
 *
 * - 基本は叩いた順に1音ずつ付ける。コールの音を叩き終えたら、次のコールの頭へ進む
 * - コールの途中で NEXT_CALL_GAP_SEC より長く空いたら、叩き損ねたとみなし、そのコールの残りを飛ばして次へ進む
 * - 叩きすぎたぶんは次のコールの音に付く（画面の帯で次の音が見えるので、「1つ戻す」で直す）
 * - 11か所より後に叩いたぶんは、言葉なし
 * 付け直す必要が無ければ、同じ配列をそのまま返す（無限に描き直さないため）。
 */
export function applyScriptWords<T extends { id: number; sec: number; word: string | null }>(
  marks: T[],
  units: ScriptUnit[],
): T[] {
  const want = assignScript(marks, units).wordById;
  if (marks.every((m) => m.word === (want.get(m.id) ?? null))) return marks;
  return marks.map((m) => ({ ...m, word: want.get(m.id) ?? null }));
}

/**
 * 言葉の付け方と、次に叩く音の位置をまとめて出す。
 * next は「次の！がすぐ来たら付く音」の通し番号（units の添字）。全部終わったら null。
 */
export function assignScript(
  marks: { id: number; sec: number }[],
  units: ScriptUnit[],
): { wordById: Map<number, string | null>; next: number | null; placed: number } {
  const byCall: number[][] = [];
  units.forEach((u, i) => (byCall[u.callIndex] ??= []).push(i));
  const order = [...marks].sort((a, b) => a.sec - b.sec || a.id - b.id);
  const wordById = new Map<number, string | null>();
  let call = 0;
  let pos = 0;
  let placed = 0;
  order.forEach((m, i) => {
    if (byCall[call] && pos >= byCall[call].length) {
      // このコールの音は叩き終えた
      call += 1;
      pos = 0;
    } else if (i > 0 && pos > 0 && m.sec - order[i - 1].sec > NEXT_CALL_GAP_SEC) {
      // コールの途中で長く空いた＝叩き損ねた。残りを飛ばす
      call += 1;
      pos = 0;
    }
    const idx = byCall[call]?.[pos];
    wordById.set(m.id, idx !== undefined ? units[idx].text : null);
    if (idx !== undefined) placed += 1;
    pos += 1;
  });
  let next: number | null;
  if (order.length === 0) next = byCall[0]?.[0] ?? null;
  else if (byCall[call] && pos < byCall[call].length) next = byCall[call][pos];
  else next = byCall[call + 1]?.[0] ?? null;
  return { wordById, next, placed };
}
