// 手元の確認用。入場の途中で「前に空きがあるのに2列以上後ろに立った人」を狙い別に数え、会場図を文字で出す。
// 実行: node --experimental-strip-types scripts/best-position/entrydbg.ts
import { buildVenue } from "../../src/pages/best-position/sim/model.ts";
import { genCrowd, simulateEntry } from "../../src/pages/best-position/sim/crowd.ts";

for (const kind of ["mall", "livehouse"] as const) {
  const venue = buildVenue(kind);
  const tot: Record<string, number> = { front: 0, oshi: 0, edge: 0 };
  for (let seed = 1; seed <= 20; seed++) {
    const crowd = genCrowd(seed, venue);
    const order = simulateEntry(venue, crowd, 9999, -1).order;
    const taken = new Set<number>();
    for (const o of order) {
      const p = crowd.people[o.no - 1];
      const s = venue.spots[o.spotId];
      const skipped = venue.spots.some((f) => f.zone === "floor" && !taken.has(f.id) && f.row <= s.row - 2 && (f.women ? p.female : true) && (!p.womenArea || f.women || !venue.spots.some((w) => w.women && !taken.has(w.id))));
      if (skipped) tot[p.aim]++;
      taken.add(s.id);
      if (seed === 1 && (taken.size === 92 || taken.size === 200)) {
        console.log(`${kind} 種1 ${taken.size}人目`);
        for (let r = 0; r < venue.rows; r++) {
          let line = "";
          for (let c = 0; c < venue.cols; c++) {
            const sp = venue.spots.find((x) => x.zone === "floor" && x.row === r && x.col === c);
            line += !sp ? " " : taken.has(sp.id) ? "#" : sp.women ? "w" : ".";
          }
          console.log(line);
        }
      }
    }
  }
  console.log(kind, "前の空きを2列以上とばした人(20通りの合計)", JSON.stringify(tot));
}
