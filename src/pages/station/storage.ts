// 見ている人の端末の中（ブラウザの保存場所）にだけ覚える物。倉庫にも計測にも送らない。
// - 選んだ推しメン
// - どのタブを最後にいつ開いたか
// 保存場所が使えない端末（設定で止めている・容量が無い等）では、読み書きを黙って諦める。
// その時は、選んでいない人と同じ見え方になる（同じ画面を開いている間だけは、選んだ推しメンで絞れる）。

const KEY_OSHI = "hut-station-oshi";
const KEY_SEEN = "hut-station-seen";

export interface Oshi {
  group: string;
  name: string;
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* 使えない端末では覚えない */
  }
}

export function readOshi(): Oshi | null {
  const raw = read(KEY_OSHI);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v && typeof v.group === "string" && typeof v.name === "string") return { group: v.group, name: v.name };
  } catch {
    /* 壊れた中身は無かったことにする */
  }
  return null;
}
export function writeOshi(oshi: Oshi | null): void {
  write(KEY_OSHI, oshi ? JSON.stringify(oshi) : null);
}

/** タブごとの「最後に開いた時刻」（ミリ秒） */
export function readSeen(): Record<string, number> {
  const raw = read(KEY_SEEN);
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    if (v && typeof v === "object") {
      const out: Record<string, number> = {};
      for (const [k, t] of Object.entries(v)) if (typeof t === "number" && Number.isFinite(t)) out[k] = t;
      return out;
    }
  } catch {
    /* 壊れた中身は無かったことにする */
  }
  return {};
}
export function writeSeen(seen: Record<string, number>): void {
  write(KEY_SEEN, JSON.stringify(seen));
}

/** タブの名前（覚える時の鍵） */
export const tabKeyAll = "all";
export const tabKeyGroup = (group: string) => `g:${group}`;
export const tabKeyMember = (group: string, name: string) => `m:${group}/${name}`;

/** 一度も開いていないタブは、直近24時間に入った分だけを新しい情報として扱う */
export const FIRST_LOOKBACK_MS = 24 * 60 * 60 * 1000;
