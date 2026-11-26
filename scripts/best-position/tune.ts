import { buildVenue } from "../../src/pages/best-position/sim/model.ts";
import type { VenueKind } from "../../src/pages/best-position/sim/model.ts";
import { genCrowd, simulateEntry } from "../../src/pages/best-position/sim/crowd.ts";
import { meanVisible } from "../../src/pages/best-position/sim/analyze.ts";
import { DEFAULT_RAISE } from "../../src/pages/best-position/sim/run.ts";
for (const kind of ["mall", "livehouse"] as VenueKind[]) {
  const venue = buildVenue(kind);
  for (const h of [1.5, 1.6, 1.7]) {
    const acc: Record<string, number> = {};
    let n = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const crowd = genCrowd(seed, venue);
      const free = simulateEntry(venue, crowd, 200, -1).freeAtTurn.map((i) => venue.spots[i]).filter((s) => s.zone === "floor" && !s.women);
      const back = free.sort((p, q) => (q.row - p.row) * 2 + Math.abs(p.x) - Math.abs(q.x))[0];
      const placed = simulateEntry(venue, crowd, 200, back.id).placed;
      for (const [k, r] of [["def", DEFAULT_RAISE], ["hi", 0.85], ["max", 1]] as [string, number][]) {
        const v = [-1, 0, 1].map((st) => meanVisible(venue, placed, back, h, seed % 6, r, st, 40));
        acc[k + "_avg"] = (acc[k + "_avg"] || 0) + (v[0] + v[1] + v[2]) / 3;
        acc[k + "_best"] = (acc[k + "_best"] || 0) + Math.max(...v);
      }
      n++;
    }
    console.log(kind, h, Object.entries(acc).map(([k, v]) => `${k}=${(v / n).toFixed(2)}`).join(" "));
  }
}
