// WORKER讃歌の「選択肢から選ぶ」を、動画なしの偽の時計で機械的に点検する。
// 使い方: node scripts/verify/worker-sanka/check-choice.mjs
// 見ること:
//  1. 選択肢のデータ: 全お題・全10か所が3択で重複なし、正解を含む、はずれが許された集まりから出ている、
//     はずれが同じお題の正解一覧に無い、文字数の差が2以内
//  2. 判定: 締め切りちょうど・過ぎた後・2回押し・前のか所の時間に押した物・巻き戻し・飛ばし
//  3. 数秒遅れて始めた人も、自分の動画の秒で同じ結果になる
//  4. 区切り（前→最中→後）が一方向にしか進まない
import { rolldown } from "rolldown";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const entry = path.join(here, "_entry.ts");
fs.writeFileSync(
  entry,
  [
    `export * from ${JSON.stringify(path.join(root, "src/pages/worker-sanka/modes/choice/judge.ts").replace(/\\/g, "/"))};`,
    `export { DECOYS, FUN_VERBS } from ${JSON.stringify(path.join(root, "src/pages/worker-sanka/modes/choice/decoys.ts").replace(/\\/g, "/"))};`,
    `export { TOPICS } from ${JSON.stringify(path.join(root, "src/pages/worker-sanka/stage/topics.ts").replace(/\\/g, "/"))};`,
    `export { CALLS, QUESTION_COUNT, VIDEO, RANGES } from ${JSON.stringify(path.join(root, "src/pages/worker-sanka/stage/song.ts").replace(/\\/g, "/"))};`,
    `export { nextPhase } from ${JSON.stringify(path.join(root, "src/pages/worker-sanka/stage/phase.ts").replace(/\\/g, "/"))};`,
  ].join("\n"),
);
const bundle = await rolldown({ input: entry, platform: "node" });
const out = path.join(os.tmpdir(), `worker-sanka-check-${process.pid}.mjs`);
await bundle.write({ file: out, format: "esm" });
fs.unlinkSync(entry);
const m = await import(pathToFileURL(out).href);
fs.unlinkSync(out);

let fails = 0;
const ok = (cond, label) => {
  if (!cond) {
    fails++;
    console.log("NG", label);
  }
};
const len = (s) => [...s].length;

// 1. 選択肢のデータ
const allAnswers = new Set(m.TOPICS.flatMap((t) => t.answers));
for (const t of m.TOPICS) {
  ok(t.answers.length === m.QUESTION_COUNT, `${t.id}: 正解が${m.QUESTION_COUNT}個`);
  const d = m.DECOYS[t.id];
  ok(Array.isArray(d) && d.length === m.QUESTION_COUNT, `${t.id}: はずれが${m.QUESTION_COUNT}か所ぶん`);
  t.answers.forEach((a, i) => {
    const [x, y] = d[i];
    const three = [a, x, y];
    ok(new Set(three).size === 3, `${t.id} ${i + 1}: 3つが重ならない (${three})`);
    for (const w of [x, y]) {
      ok(!t.answers.includes(w), `${t.id} ${i + 1}: はずれ「${w}」が同じお題の正解に無い`);
      ok(allAnswers.has(w) || m.FUN_VERBS.includes(w), `${t.id} ${i + 1}: はずれ「${w}」は他のお題の正解かおふざけ集`);
      ok(Math.abs(len(w) - len(a)) <= 2, `${t.id} ${i + 1}: 「${w}」と「${a}」の文字数の差が2以内`);
    }
  });
}
const lastCall = m.CALLS[m.CALLS.length - 1];
ok(lastCall.text === "応援してる", "最後のコールは応援してる");
ok(m.TOPICS[0].id === "original" && m.TOPICS[0].label === "原曲", "先頭のお題は原曲");

// 2. 判定
const D = m.CALLS.slice(0, m.QUESTION_COUNT).map((c) => c.endSec);
const O = m.CALLS.slice(0, m.QUESTION_COUNT).map((c) => c.sec);
const mid = (i) => (O[i] + D[i]) / 2;
const play = (events, offset = 0) => {
  // events: [{at: 曲の頭からの秒, slot, id}] / offset: その人の動画が何秒遅れて始まったか（壁の時計で）
  // 判定は動画の秒だけで行うので、offset は動画の秒には影響しない（その人の動画の秒＝曲の秒）
  let answers = [];
  let maxSeen = -Infinity;
  for (const e of events) {
    const videoSec = e.at; // 端末ごとの動画の秒
    void offset;
    if (e.seekTo !== undefined) {
      maxSeen = Math.max(maxSeen, e.seekTo);
      continue;
    }
    maxSeen = Math.max(maxSeen, videoSec);
    const a = m.acceptAnswer(e.slot, e.id, videoSec, D, maxSeen, answers, O);
    if (a) answers = [...answers, a];
  }
  return answers;
};
// 締め切りちょうどは受け付ける。0.01秒過ぎは受け付けない
ok(play([{ at: D[0], slot: 0, id: 0 }]).length === 1, "締め切りちょうどは受け付ける");
ok(play([{ at: D[0] + 0.01, slot: 0, id: 0 }]).length === 0, "締め切りを過ぎたら受け付けない");
// 2回押しは最初の1回だけ
const twice = play([{ at: O[0] + 0.1, slot: 0, id: 1 }, { at: O[0] + 0.2, slot: 0, id: 0 }]);
ok(twice.length === 1 && twice[0].optionId === 1, "1か所につき最初の1回だけ");
// 前のか所の時間に、後ろのか所へ押した物は受け付けない
ok(play([{ at: O[1] - 0.05, slot: 1, id: 0 }]).length === 0, "まだ開いていないか所は受け付けない");
ok(play([{ at: O[0], slot: 0, id: 0 }]).length === 0, "コールの1音目ちょうどはまだ開いていない");
ok(play([{ at: O[0] + 0.01, slot: 0, id: 0 }]).length === 1, "コールの1音目を過ぎたら受け付ける");
for (let i = 0; i < D.length; i++) ok(D[i] > O[i] && (i === 0 || O[i] > D[i - 1]), `${i + 1}か所目: 開いてから締め切るまでが前のか所と重ならない`);
for (let i = 0; i < D.length; i++) ok(m.slotAt(mid(i), D, O) === i && m.slotAt(O[i], D, O) === -1, `${i + 1}か所目: slotAt が開いている間だけ返す`);
// 巻き戻し: 締め切りを過ぎたあとに戻って押しても受け付けない
ok(play([{ seekTo: D[0] + 1 }, { at: mid(0), slot: 0, id: 0 }]).length === 0, "巻き戻しても締まったか所は開かない");
// 飛ばし: 先へ飛ばして戻らなかったか所は答えなし
const skipped = play([{ seekTo: O[4] }, { at: mid(4), slot: 4, id: 0 }]);
ok(m.verdictOf(0, skipped) === "missed" && m.verdictOf(4, skipped) === "correct", "飛ばしたか所は答えなし・その後は答えられる");
// 点数は正解の数だけ
const full = play(D.map((d, i) => ({ at: mid(i), slot: i, id: i % 2 === 0 ? 0 : 2 })));
ok(m.scoreOf(full) === 5, `全10か所に答えて正解5つなら5点（実際 ${m.scoreOf(full)}）`);
// 正誤は番号で持つ: 並びを混ぜても正解は id 0 のまま
const opts = [{ id: 0, text: "A" }, { id: 1, text: "B" }, { id: 2, text: "C" }];
for (let seed = 0; seed < 200; seed++) {
  const s = m.shuffleOptions(opts, seed);
  ok(s.length === 3 && s.find((o) => o.id === 0).text === "A", `混ぜても正解の文字は変わらない (seed ${seed})`);
}
const positions = new Set(Array.from({ length: 60 }, (_, s) => m.shuffleOptions(opts, s).findIndex((o) => o.id === 0)));
ok(positions.size === 3, "正解の位置は上・中・下のどれにもなる");

// 3. 数秒遅れて始めた人: 同じ押し方（自分の動画の秒で同じ所）なら同じ結果
const a1 = play(D.map((d, i) => ({ at: mid(i), slot: i, id: 0 })), 0);
const a2 = play(D.map((d, i) => ({ at: mid(i), slot: i, id: 0 })), 4.2);
ok(m.scoreOf(a1) === 10 && m.scoreOf(a2) === 10, "4.2秒遅れて始めた人も10点");

// 4. 区切り（ショート・フルの両方で）
for (const [name, R] of Object.entries(m.RANGES)) {
  let p = "before";
  p = m.nextPhase(p, R.startSec, false, false, R);
  ok(p === "before", `${name}: 頭合わせしただけでは曲の前のまま`);
  p = m.nextPhase(p, R.startSec + 0.1, false, false, R);
  ok(p === "before", `${name}: 流れていなければ曲の前のまま`);
  p = m.nextPhase(p, R.startSec + 0.1, true, false, R);
  ok(p === "during", `${name}: 流れて範囲の頭を過ぎたら最中`);
  p = m.nextPhase(p, R.startSec - 5, true, false, R);
  ok(p === "during", `${name}: 巻き戻しても最中のまま`);
  p = m.nextPhase(p, R.endSec - 0.1, true, false, R);
  ok(p === "after", `${name}: 範囲の終わりで後`);
  p = m.nextPhase(p, R.startSec + 1, true, false, R);
  ok(p === "after", `${name}: 後から戻らない`);
  ok(m.CALLS.every((c) => c.sec > R.startSec && c.endSec < R.endSec - 0.3), `${name}: コール11か所がすべて範囲の中`);
}

console.log(fails === 0 ? "ALL OK" : `${fails} 件 NG`);
process.exit(fails === 0 ? 0 : 1);
