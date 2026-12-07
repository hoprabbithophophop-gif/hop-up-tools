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
 * 叩いた！に、時刻の早い順で台本の音を付け直す。
 * 消したり1つ戻したりしても、残った！に頭から順に付き直る。
 * 台本より多く叩いたぶんは言葉なし（null）になる。
 * 付け直す必要が無ければ、同じ配列をそのまま返す（無限に描き直さないため）。
 */
export function applyScriptWords<T extends { id: number; sec: number; word: string | null }>(
  marks: T[],
  units: ScriptUnit[],
): T[] {
  const order = [...marks].sort((a, b) => a.sec - b.sec || a.id - b.id);
  const want = new Map<number, string | null>();
  order.forEach((m, i) => want.set(m.id, units[i]?.text ?? null));
  if (marks.every((m) => m.word === want.get(m.id))) return marks;
  return marks.map((m) => ({ ...m, word: want.get(m.id) ?? null }));
}
