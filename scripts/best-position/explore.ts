// 手元の調べ物用(配る物には入らない)。実行: node --experimental-strip-types scripts/best-position/explore.ts
import { buildVenue, MEMBER_HOME_X } from "../../src/pages/best-position/sim/model.ts";
import { genCrowd, simulateEntry } from "../../src/pages/best-position/sim/crowd.ts";
import { bestAtSpot, findBest, meanVisible } from "../../src/pages/best-position/sim/analyze.ts";

const venue = buildVenue("mall");
for (const seed of [1, 2, 3]) {
  const crowd = genCrowd(seed, venue);
  const r = simulateEntry(venue, crowd, 9999, -1);
  const at = (n: number) => r.order.slice(0, n).map((o) => ({ s: venue.spots[o.spotId], p: crowd.people[o.no - 1] }));
  const a = at(20), b = at(100), c = at(200);
  const row0 = a.filter((e) => e.s.row === 0);
  const xs = row0.map((e) => e.s.x);
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (const e of b) { const X = e.s.x, Y = MEMBER_HOME_X[e.p.oshi]; sx += X; sy += Y; sxx += X * X; syy += Y * Y; sxy += X * Y; }
  const n = b.length, corr = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  const center = venue.spots.filter((s) => s.zone === "floor" && Math.abs(s.x) < 2.5 && s.row < 8 && !s.women);
  const edge = venue.spots.filter((s) => s.zone === "floor" && (s.col < 3 || s.col >= venue.cols - 3) && s.row >= 4 && !s.women);
  const tk = new Set(c.map((e) => e.s.id));
  console.log(`seed${seed} 20人目まで: 最前列${row0.length}人 幅${(Math.max(...xs) - Math.min(...xs)).toFixed(1)}m / 100人目まで: 相関${corr.toFixed(2)} / 200人目: センター前${(center.filter((s) => tk.has(s.id)).length / center.length).toFixed(2)} 端${(edge.filter((s) => tk.has(s.id)).length / edge.length).toFixed(2)}`);
  // 上から見た図(200人目)
  if (seed === 1) for (const n2 of [20, 100, 200]) {
    const t2 = new Set(at(n2).map((e) => e.s.id));
    console.log(`--- ${n2}人`);
    for (let row = 0; row < venue.rows; row++) console.log(venue.spots.filter((s) => s.zone === "floor" && s.row === row).map((s) => (t2.has(s.id) ? "#" : s.women ? "w" : ".")).join(""));
  }
}
// 150cm・200番・正面後方
const crowd = genCrowd(1, venue);
const free = simulateEntry(venue, crowd, 200, -1).freeAtTurn.map((i) => venue.spots[i]);
console.log("200番の時に空いている場所:", free.length, "床:", free.filter((s) => s.zone === "floor").length);
const back = free.filter((s) => s.zone === "floor" && !s.women).sort((p, q) => Math.abs(p.x) + (venue.rows - p.row) * 0.3 - (Math.abs(q.x) + (venue.rows - q.row) * 0.3))[0];
console.log("正面後方:", back);
for (const h of [1.5, 1.7]) {
  const placed = simulateEntry(venue, crowd, 200, back.id).placed;
  for (const raise of [0.05, 0.3, 0.6, 0.85, 1]) console.log(`h${h} raise${raise}`, meanVisible(venue, placed, back, h, 2, raise, 0, 60).toFixed(3));
  console.log("その場所の最良", bestAtSpot(venue, crowd, 200, back, h, 2, 60));
}
const t0 = Date.now();
console.log("全体の最良(150cm)", await findBest(venue, crowd, 200, 1.5, 2, false), Date.now() - t0, "ms");
for (const z of ["side", "upper"]) { const s = free.find((f) => f.zone === z)!; console.log(z, bestAtSpot(venue, crowd, 200, s, 1.5, 2, 60)); }
