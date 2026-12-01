// 実行: node --experimental-strip-types --test src/pages/best-position/sim/sim.test.ts
// ベスポジの計算部分の確認。完成の線(docs/definition-of-done.md)のシナリオ1〜4と「出さない条件」のうち、数値で確かめられる所を見る。
import { test } from "node:test";
import assert from "node:assert/strict";
import { MEMBERS, MEMBER_HOME_X, SONG_LEN, buildVenue } from "./model.ts";
import type { Spot, Venue, VenueKind } from "./model.ts";
import { genCrowd, simulateEntry } from "./crowd.ts";
import type { Crowd } from "./crowd.ts";
import { canStand, findBest, meanVisible } from "./analyze.ts";
import { aimAt, coverBy, crowdOccs, dollOccs, evalView, oshiPoints, project } from "./view.ts";
import {
  DEFAULT_RAISE, TICK, behindSkipSpot, camPos, grainOf, newRun, selfSatisfaction, someoneBehind, stepRun, zoomQuality,
} from "./run.ts";
import type { Input, RunSetup } from "./run.ts";

const NOBODY = 9999; // 自分を入れずに全員入場させる時の番号

function backCenter(venue: Venue, crowd: Crowd, no: number): Spot {
  const free = simulateEntry(venue, crowd, no, -1).freeAtTurn.map((i) => venue.spots[i]).filter((s) => s.zone === "floor" && !s.women);
  return free.sort((p, q) => (q.row - p.row) * 2 + Math.abs(p.x) - Math.abs(q.x))[0];
}
function makeSetup(kind: VenueKind, seed: number, no: number, hCm: number, oshi: number, pick: (v: Venue, c: Crowd) => Spot): RunSetup {
  const venue = buildVenue(kind), crowd = genCrowd(seed, venue), spot = pick(venue, crowd);
  return { venue, placed: simulateEntry(venue, crowd, no, spot.id).placed, spot, h: hCm / 100, oshi };
}
/** 推しにまっすぐ向け続けて撮る */
function play(setup: RunSetup, fixed: Partial<Input>, seconds = SONG_LEN) {
  const st = newRun(), behind = someoneBehind(setup), skip = behindSkipSpot(setup);
  let maxShake = 0, byBox = 0, byDoll = 0, byHead = 0, byArm = 0, focus = 0;
  while (st.t < seconds - 1e-6) {
    const raise = fixed.raise ?? DEFAULT_RAISE, step = fixed.step ?? 0;
    const a = aimAt(camPos(setup, raise, step), oshiPoints(setup.venue, setup.oshi, st.t).body[2]);
    const f = stepRun(setup, st, { yaw: a.yaw, pitch: a.pitch, zoom: fixed.zoom ?? 1, raise, step }, behind, skip);
    maxShake = Math.max(maxShake, f.shake);
    byBox += f.ev.byBox; byDoll += f.ev.byDoll; byHead += f.ev.byHead; byArm += f.ev.byArm; focus += f.focusNear * TICK;
  }
  return { st, maxShake, byBox, byDoll, byHead, byArm, focus };
}

test("同じ並びの番号なら、観客の並びは同じになる", () => {
  const venue = buildVenue("mall");
  const a = simulateEntry(venue, genCrowd(123456, venue), 200, 309).order;
  const b = simulateEntry(venue, genCrowd(123456, venue), 200, 309).order;
  assert.deepEqual(a, b);
  // 自分の立ち位置を変えても、自分より前の番号の人の場所は変わらない
  const c = simulateEntry(venue, genCrowd(123456, venue), 200, 300).order;
  assert.deepEqual(a.slice(0, 199), c.slice(0, 199));
  const d = simulateEntry(venue, genCrowd(123457, venue), 200, 309).order;
  assert.notDeepEqual(a, d);
});

// シナリオ1の読み方(2026-11-27 Hop 承認): 最前列から列ごとに埋まる。同じ列ではまん中が先で端が後。推し側への寄りは弱い。
test("シナリオ1: 最前列が横に埋まる → 列ごとに後ろへ埋まる → 同じ列ではまん中が先で端が後(推し側への寄りは弱い)", () => {
  for (const kind of ["mall", "livehouse"] as VenueKind[]) {
    const venue = buildVenue(kind);
    const rows: string[] = [];
    let ownSum = 0, rndSum = 0, rowPairs = 0, rowOk = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const crowd = genCrowd(seed, venue);
      const order = simulateEntry(venue, crowd, NOBODY, -1).order.map((o) => ({ s: venue.spots[o.spotId], p: crowd.people[o.no - 1] }));
      // (1) 最初の20人: 半分以上が最前列に入り、最前列の人は会場の幅の半分以上に広がる。3列目より後ろはほぼ空
      const first = order.slice(0, 20).filter((e) => e.s.row === 0);
      const xs = first.map((e) => e.s.x);
      const span = (Math.max(...xs) - Math.min(...xs)) / (venue.areaHalfW * 2);
      const deep20 = order.slice(0, 20).filter((e) => e.s.row >= 3).length;
      // (2) 推し側への寄り: 弱いが、でたらめよりは近い(20通りの平均で見る)
      const mid = order.slice(20, 100).filter((e) => e.p.aim !== "edge");
      const own = mid.reduce((a, e) => a + Math.abs(e.s.x - MEMBER_HOME_X[e.p.oshi] * 1.4), 0) / mid.length;
      const rnd = mid.reduce((a, e, i) => a + Math.abs(mid[(i * 7 + 3) % mid.length].s.x - MEMBER_HOME_X[e.p.oshi] * 1.4), 0) / mid.length;
      ownSum += own; rndSum += rnd;
      const when = (set: Spot[], frac: number) => {
        const ids = new Set(set.map((s) => s.id));
        let c = 0;
        for (let i = 0; i < order.length; i++) if (ids.has(order[i].s.id) && ++c >= frac * set.length) return i + 1;
        return Infinity;
      };
      // (3) 列ごとに後ろへ: r列目が8割埋まるのは、r+2列目が8割埋まるより先
      // (4) 同じ列では、まん中の半分が8割埋まるのが、両端3つずつが8割埋まるより先
      const line: string[] = [];
      for (let r = 0; r <= 7; r++) {
        const row = (rr: number) => venue.spots.filter((s) => s.zone === "floor" && s.row === rr && !s.women);
        assert.ok(when(row(r), 0.8) < when(row(r + 2), 0.8), `${kind} 種${seed} ${r}列目より先に${r + 2}列目が埋まった`);
        const center = row(r).filter((s) => Math.abs(s.x) < venue.areaHalfW * 0.5);
        const edge = row(r).filter((s) => s.col >= venue.cols - 3 || (s.col < 3));
        if (edge.length < 3) continue;
        const tc = when(center, 0.8), te = when(edge, 0.8);
        rowPairs++; if (tc < te) rowOk++;
        if (r === 4) line.push(`5列目 まん中${tc}人目 端${te}人目`);
      }
      rows.push(`${kind} 種${seed}: 最前列${first.length}/20人 幅${(span * 100).toFixed(0)}% 3列目以降${deep20}人 | 推しまでの距離 ${own.toFixed(2)}m(でたらめ ${rnd.toFixed(2)}m) | ${line.join(" ")}`);
      assert.ok(first.length >= 10, `最前列 ${first.length}`);
      assert.ok(span >= 0.5, `幅 ${span}`);
      assert.ok(deep20 <= 2, `3列目以降 ${deep20}`);
    }
    console.log(rows.slice(0, 3).join("\n"));
    console.log(`${kind}: 推しまでの距離の平均 ${(ownSum / 20).toFixed(2)}m(でたらめ ${(rndSum / 20).toFixed(2)}m) / まん中が端より先に埋まった列 ${rowOk}/${rowPairs}`);
    assert.ok(ownSum < rndSum, `寄り ${ownSum} vs ${rndSum}`);
    assert.ok(rowOk >= rowPairs * 0.9, `まん中が先 ${rowOk}/${rowPairs}`);
  }
});

test("入場: 前に行きたい気持ちが一番強い。前に空きがあるのに2列以上後ろに立つ人はいない(Hop の言葉 2026-11-27)", () => {
  for (const kind of ["mall", "livehouse"] as VenueKind[]) {
    const venue = buildVenue(kind);
    for (let seed = 1; seed <= 20; seed++) {
      const crowd = genCrowd(seed, venue);
      const order = simulateEntry(venue, crowd, NOBODY, -1).order;
      const taken = new Set<number>();
      // その人が入ってよい場所(女性限定エリアは女性だけ)の中で、空いている一番前の列
      for (const o of order) {
        const s = venue.spots[o.spotId];
        const female = crowd.people[o.no - 1].female;
        const frontFree = Math.min(...venue.spots.filter((f) => f.zone === "floor" && (!f.women || female) && !taken.has(f.id)).map((f) => f.row));
        assert.ok(s.row - frontFree < 2, `${kind} 種${seed} ${o.no}番: ${s.row}列目に立ったが ${frontFree}列目が空いていた`);
        taken.add(s.id);
      }
    }
  }
});

test("出さない条件: 身長150cmで、どの番号・どの会場でも最良が0にならない", async () => {
  let min = 1, count = 0;
  for (const kind of ["mall", "livehouse"] as VenueKind[]) {
    const venue = buildVenue(kind);
    for (let seed = 1; seed <= 5; seed++) {
      const crowd = genCrowd(seed, venue);
      for (const no of [1, 60, 120, 200, 260, 300]) for (const women of [false, true]) {
        const b = await findBest(venue, crowd, no, 1.5, (seed + no) % MEMBERS, women, undefined, 1e9);
        min = Math.min(min, b.value); count++;
        assert.ok(b.value > 0.1, `${kind} 種${seed} ${no}番 女性限定${women}: ${b.value}`);
      }
    }
  }
  console.log(`150cm の最良: ${count}通りの最小 ${min.toFixed(2)}`);
});

test("シナリオ2: 150cm・200番・商業施設型・正面後方で、0点固定にならない", () => {
  let zero = 0;
  const lines: string[] = [];
  for (let seed = 1; seed <= 10; seed++) {
    const setup = makeSetup("mall", seed, 200, 150, seed % MEMBERS, (v, c) => backCenter(v, c, 200));
    const best = Math.max(...[DEFAULT_RAISE, 0.85].flatMap((r) => [-1, 0, 1].map((s) => meanVisible(setup.venue, setup.placed, setup.spot, 1.5, setup.oshi, r, s, 45))));
    lines.push(`種${seed}: ${best.toFixed(2)}`);
    if (best <= 0.02) zero++;
  }
  console.log("正面後方で構えを変えた時の最良:", lines.join(" "));
  assert.equal(zero, 0);
});

test("シナリオ3: 撮り方の代償と、後ろの人への影響", () => {
  // 170cm・120番・商業施設型・空いている中でいちばん前のまん中
  const pick = (v: Venue, c: Crowd) => {
    const free = simulateEntry(v, c, 120, -1).freeAtTurn.map((i) => v.spots[i]).filter((s) => s.zone === "floor" && !s.women);
    return free.sort((p, q) => p.row * 2 + Math.abs(p.x) - (q.row * 2 + Math.abs(q.x)))[0];
  };
  const setup = makeSetup("mall", 3, 120, 170, 2, pick);
  assert.ok(someoneBehind(setup), "後ろに人がいる場所で確かめる");
  // 寄ると前の頭が画面から外れる(手前3mの観客が画面に占める割合が減る)。
  // ふつうの構えは顔の前(2026-12-01 Hop)なので、頭の間から覗く形になる。頭越しに構えた時(腕を高め)で見る
  const UP = 0.85;
  const cam = camPos(setup, UP, 0), t = 10;
  const a = aimAt(cam, oshiPoints(setup.venue, setup.oshi, t).body[2]);
  const occs = crowdOccs(setup.placed, t);
  const cover = (zoom: number) => coverBy({ ...cam, yaw: a.yaw, pitch: a.pitch, zoom }, occs, -1, 1, -1, 1, 18, 32, 3);
  console.log(`手前の観客が画面に占める割合: 1倍 ${cover(1).toFixed(2)} / 3倍 ${cover(3).toFixed(2)} / 5倍 ${cover(5).toFixed(2)}`);
  assert.ok(cover(1) > 0.3 && cover(3) < cover(1) && cover(5) < cover(3));
  // 1つの並びだけで線を引かない。10通りの並びで、寄るほど減ることと、減り方の平均を見る
  let r3 = 0, r5 = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const su = makeSetup("mall", seed, 120, 170, 2, pick);
    const c2 = camPos(su, UP, 0);
    const a2 = aimAt(c2, oshiPoints(su.venue, su.oshi, t).body[2]);
    const o2 = crowdOccs(su.placed, t);
    const cv = (zoom: number) => coverBy({ ...c2, yaw: a2.yaw, pitch: a2.pitch, zoom }, o2, -1, 1, -1, 1, 18, 32, 3);
    assert.ok(cv(3) <= cv(1) && cv(5) <= cv(3), `種${seed}: ${cv(1)} ${cv(3)} ${cv(5)}`);
    r3 += cv(3) / Math.max(0.01, cv(1)) / 10; r5 += cv(5) / Math.max(0.01, cv(1)) / 10;
  }
  console.log(`寄った時に残る手前の観客(等倍を1として、10通りの平均): 3倍 ${r3.toFixed(2)} / 5倍 ${r5.toFixed(2)}`);
  assert.ok(r3 < 0.7 && r5 < 0.4, `残り 3倍 ${r3} 5倍 ${r5}`);
  // 最大まで寄ると画質が荒れる
  assert.equal(grainOf(1), 0);
  assert.equal(grainOf(5), 1);
  assert.ok(zoomQuality(5) < zoomQuality(2));
  const normal = play(setup, {}), zoom3 = play(setup, { zoom: 3 }), zoomed = play(setup, { zoom: 5 });
  // 腕を上げすぎるとブレる
  const high = play(setup, { raise: 1 }, 10);
  console.log(`ブレの強さ: ふつう ${normal.maxShake.toFixed(2)} / 上げすぎ ${high.maxShake.toFixed(2)}`);
  assert.equal(normal.maxShake, 0);
  assert.ok(high.maxShake > 0.9);
  // 後ろに誰もいない場所(正面のいちばん後ろ・上の階)でも、上げすぎるとブレる。上げすぎの手前ではブレない
  const lonePicks = [
    (v: Venue, c: Crowd) => backCenter(v, c, 200),
    (v: Venue, c: Crowd) => simulateEntry(v, c, 200, -1).freeAtTurn.map((i) => v.spots[i]).filter((x) => x.zone === "upper")[0],
  ];
  for (const pk of lonePicks) {
    const lone = makeSetup("mall", 4, 200, 150, 1, pk);
    assert.ok(play(lone, { raise: 1 }, 6).maxShake > 0.9);
    assert.equal(play(lone, { raise: 0.85 }, 6).maxShake, 0);
  }
  // 170cmで腕を上げて撮ると、真後ろの150cmの人の画面に自分の頭と腕が写る(その人から見た推しの点を自分が隠している)
  const up = play(setup, { raise: 0.85 });
  console.log(`真後ろの人から見た推しを自分が隠した量(90秒中の秒数換算): ふつう ${normal.st.behindBlockedByMe.toFixed(1)} / 腕を上げる ${up.st.behindBlockedByMe.toFixed(1)}`);
  assert.ok(up.st.behindBlockedByMe > 5);
  // 膝を曲げると、自分はブレて点数が下がり、真後ろの人は良くなり、自己満足度が上がる
  const knee = play(setup, { raise: 0.05 });
  console.log(`点数の元: ふつう ${normal.st.sum.toFixed(1)} / 膝 ${knee.st.sum.toFixed(1)} / 3倍 ${zoom3.st.sum.toFixed(1)} / 5倍 ${zoomed.st.sum.toFixed(1)} | 真後ろの人の見え具合: ふつう ${normal.st.behindSum.toFixed(1)} / 膝 ${knee.st.behindSum.toFixed(1)} | 自己満足度: ふつう ${selfSatisfaction(normal.st)} / 膝 ${selfSatisfaction(knee.st)}`);
  assert.ok(knee.maxShake > 0.3);
  assert.ok(knee.st.sum < normal.st.sum);
  assert.ok(knee.st.behindSum > normal.st.behindSum);
  assert.equal(selfSatisfaction(normal.st), 0);
  assert.equal(selfSatisfaction(knee.st), 100);
  // 最大まで寄ると、荒れない倍率(3倍)より点数が下がる
  assert.ok(zoomed.st.sum < zoom3.st.sum);
  // 手前の頭が大きく入るとピントを取られる: すぐ前の人の頭へ向けるとピントが手前に移る
  const front = setup.placed.filter((p) => p.z < setup.spot.z - 0.2 && p.z > setup.spot.z - 0.8).sort((p, q) => Math.abs(p.x - setup.spot.x) - Math.abs(q.x - setup.spot.x))[0];
  const st = newRun();
  let fn = 0;
  for (let i = 0; i < 60; i++) {
    const c = camPos(setup, 0.3, 0);
    const h = aimAt(c, { x: front.x, y: front.h - 0.1, z: front.z });
    fn = stepRun(setup, st, { yaw: h.yaw, pitch: h.pitch, zoom: 2, raise: 0.3, step: 0 }, true, -1).focusNear;
  }
  console.log(`すぐ前の頭へ向けた時のピント(1=手前): ${fn.toFixed(2)} / 推しへ向けて撮った時に手前へ取られた秒数 ${normal.focus.toFixed(1)}`);
  assert.ok(fn > 0.9);
});

test("シナリオ4: ステージ横は機材と人形の重なり、上の階は頭が入らず全員が小さく収まる", () => {
  let boxHit = 0, dollHit = 0;
  for (const oshi of [0, 2, 5]) {
    const side = makeSetup("mall", 2, 150, 150, oshi, (v, c) => simulateEntry(v, c, 150, -1).freeAtTurn.map((i) => v.spots[i]).filter((s) => s.zone === "side" && s.x < 0)[0]);
    // 顔の前の構えでは前の人の頭でほぼ隠れるので、頭越しに構えた時(腕を高め・上げすぎの手前)で見る
    const r = play(side, { raise: 0.85 });
    boxHit += r.byBox; dollHit += r.byDoll;
    console.log(`ステージ横(推し${oshi}): 機材に隠れた点 ${r.byBox} / ほかの人形に隠れた点 ${r.byDoll} / 観客の頭 ${r.byHead}`);
  }
  assert.ok(boxHit > 0 && dollHit > 0);
  const upper = makeSetup("mall", 2, 150, 150, 2, (v, c) => simulateEntry(v, c, 150, -1).freeAtTurn.map((i) => v.spots[i]).filter((s) => s.zone === "upper").sort((p, q) => Math.abs(p.x) - Math.abs(q.x))[0]);
  const u = play(upper, {});
  console.log(`上の階: 観客の頭に隠れた点 ${u.byHead} / 腕 ${u.byArm} / 点数の元 ${u.st.sum.toFixed(1)}`);
  assert.equal(u.byHead + u.byArm, 0);
  // 全員が画面に収まる(ステージのまん中へ向けた等倍の画面に、6人の頭と足元が全部入る)。そして小さい
  const cam = camPos(upper, DEFAULT_RAISE, 0);
  const a = aimAt(cam, { x: 0, y: upper.venue.stageH + 0.8, z: -1.6 });
  let allIn = true, size = 0;
  for (let t = 1; t < SONG_LEN; t += 3) for (let m = 0; m < MEMBERS; m++) {
    const pts = oshiPoints(upper.venue, m, t);
    for (const p of [pts.face[0], pts.legs[0]]) {
      const pr = project({ ...cam, yaw: a.yaw, pitch: a.pitch, zoom: 1 }, p);
      if (Math.abs(pr.xn) > 1 || Math.abs(pr.yn) > 1) allIn = false;
    }
    size = Math.max(size, evalView(upper.venue, { ...cam, yaw: a.yaw, pitch: a.pitch, zoom: 1 }, pts, [], dollOccs(upper.venue, t, m)).size);
  }
  const floor = makeSetup("mall", 2, 150, 150, 2, (v) => v.spots.filter((s) => s.zone === "floor" && s.row === 3 && Math.abs(s.x) < 0.3)[0]);
  const fc = camPos(floor, DEFAULT_RAISE, 0), fp = oshiPoints(floor.venue, 2, 1), fa = aimAt(fc, fp.body[2]);
  const floorSize = evalView(floor.venue, { ...fc, yaw: fa.yaw, pitch: fa.pitch, zoom: 1 }, fp, [], []).size;
  console.log(`等倍で見た上半身の大きさ(画面の縦に占める割合): 上の階 最大 ${(size * 100).toFixed(1)}% / 前から4列目 ${(floorSize * 100).toFixed(1)}%`);
  assert.ok(allIn);
  assert.ok(size < floorSize * 0.5);
  assert.ok(canStand(upper.spot, false) && canStand(upper.spot, true));
});

test("入場: 自分の番に立てる場所へ(一般・女性限定エリアとも)、入口から人をすり抜けずに歩いて行ける", async () => {
  const { walkPath } = await import("./walk.ts");
  const { standable } = await import("./analyze.ts");
  let checked = 0, straight = 0;
  for (const kind of ["mall", "livehouse"] as VenueKind[]) {
    const venue = buildVenue(kind);
    for (const seed of [1, 42, 123456, 777]) {
      const crowd = genCrowd(seed, venue);
      for (const no of [2, 60, 150, 200, 290]) {
        const pre = simulateEntry(venue, crowd, no, -1);
        const taken = new Set(pre.placed.map((p) => p.spotId));
        const people = pre.placed.filter((p) => venue.spots[p.spotId].zone === "floor");
        for (const s of [false, true].flatMap((w) => standable(venue, pre.freeAtTurn, w)).filter((x) => x.zone === "floor")) {
          const path = walkPath(venue, taken, { x: venue.gateX, z: venue.gateZ }, s);
          checked++;
          const end = path[path.length - 1];
          assert.ok(Math.hypot(end.x - s.x, end.z - s.z) < 1e-9, "道の終わりが選んだ場所");
          if (path.length === 2) straight++;
          // 道のどの点も、立っている人の真上を通らない(人の中心から 0.2m 以内に入らない)
          for (let i = 1; i < path.length; i++) {
            const a = path[i - 1], b = path[i];
            for (let k = 0; k <= 20; k++) {
              const x = a.x + ((b.x - a.x) * k) / 20, z = a.z + ((b.z - a.z) * k) / 20;
              for (const p of people) assert.ok(Math.hypot(venue.spots[p.spotId].x - x, venue.spots[p.spotId].z - z) > 0.2, `人の上を通る ${kind} ${seed} ${no}`);
            }
          }
        }
      }
    }
  }
  assert.ok(checked > 1000, `確かめた数 ${checked}`);
});

test("保存する動画の見どころ: 触った瞬間の前後を拾い、少ない時はよく見えていた所で3つにそろえる", async () => {
  const { pickClips, clipsLen, CLIP_MAX } = await import("./clips.ts");
  const R = 11, ticks = Math.round(SONG_LEN / TICK);
  const at = { zoom: 5, raise: 8, step: 9, gain: 10 };
  const mk = (ops: number[]) => {
    const f = new Float32Array(ticks * R);
    for (let i = 0; i < ticks; i++) { f[i * R + 5] = 1; f[i * R + 8] = 0.6; f[i * R + 10] = i > 1500 && i < 1650 ? 1 : 0.1; }
    for (const t of ops) for (let i = Math.round(t / TICK); i < ticks; i++) f[i * R + 5] += 0.5;
    return f;
  };
  // 何も触らない回: よく見えていた所(50〜55秒)を含む3つ
  const none = pickClips(mk([]), ticks, R, TICK, SONG_LEN, at);
  assert.equal(none.length, 3);
  assert.ok(none.some((c) => c.from >= 49 && c.to <= 56), JSON.stringify(none));
  // 2回触った回: その2つ+よく見えていた所
  const two = pickClips(mk([10, 70]), ticks, R, TICK, SONG_LEN, at);
  assert.equal(two.length, 3);
  assert.ok(two.some((c) => c.from <= 10 && c.to >= 12) && two.some((c) => c.from <= 70 && c.to >= 72));
  // 何度も触った回: 4つまで。長さは20秒以内
  const many = pickClips(mk([5, 15, 25, 35, 45, 55, 65, 75, 85]), ticks, R, TICK, SONG_LEN, at);
  assert.ok(many.length <= CLIP_MAX && clipsLen(many) <= 20, JSON.stringify(many));
  for (let i = 1; i < many.length; i++) assert.ok(many[i].from >= many[i - 1].to, "重ならない");
});

test("機種のカメラ: わからない時は今までと同じ。光学の倍率ちょうどは荒れず、寄れる最大では荒れる", async () => {
  const { DEVICES, UNKNOWN_DEVICE, deviceById } = await import("./devices.ts");
  for (const z of [1, 2, 3, 4, 5]) {
    assert.equal(grainOf(z, UNKNOWN_DEVICE.lens), grainOf(z));
    assert.equal(zoomQuality(z, UNKNOWN_DEVICE.lens), zoomQuality(z));
  }
  const pm = deviceById("16promax").lens;
  assert.equal(grainOf(5, pm), 0);
  assert.equal(zoomQuality(5, pm), 1);
  assert.equal(grainOf(25, pm), 1);
  // どの機種でも、いちばん寄った所は荒れる(シナリオ3「最大まで寄ると画質が荒れる」)
  for (const d of DEVICES) assert.ok(grainOf(d.lens.max, d.lens) > 0.9, d.name);
});
