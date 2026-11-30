// export_bodies.py が書き出した JSON から、ページで使う2つのファイルを作る。
//   src/pages/best-position/bodyMesh.ts      … 絵に使う形(頂点・三角・色分け・骨への付き具合・髪)
//   src/pages/best-position/sim/bodyShape.ts … 見え方の計算に使う寸法(関節・腕の太さ・胴の輪切り・頭・髪)
// どちらも「身長を1」とした大きさで持つ(y=0 が床、x=その人の右が＋、z=背中側が＋)。
// 実行: node scripts/best-position/assets/gen_body.mjs <bodies.json> [glbbodies.json]
//   bodies.json   … export_bodies.py の書き出し(LowPoly Posed Humans の男女と髪型)
//   glbbodies.json … export_glb_bodies.py の書き出し(Ultimate Modular Men / Women の普段着の人。髪は体に付いている)
import fs from "node:fs";

const src = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const extra = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : [];
/** 線形の色(素材の値)を、ページで使う色の値に直す */
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const r4 = (x) => Math.round(x * 10000) / 10000;
/** 髪を頭のてっぺんからどれだけ上に出すか・後ろへずらすか(素材の単位) */
const HAIR_UP = 0.03, HAIR_BACK = 0.02;
/** 胴を輪切りにする高さ(身長を1として) */
const BANDS = [0, 0.12, 0.3, 0.47, 0.56, 0.66, 0.74, 0.79, 0.83, 0.875];
const HEAD_FROM = 0.868;

function norm(body) {
  const H = body.meta.height - body.meta.minY, y0 = body.meta.minY;
  const n = body.pos.length / 3;
  const pos = new Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = body.pos[i * 3] / H;
    pos[i * 3 + 1] = (body.pos[i * 3 + 1] - y0) / H;
    pos[i * 3 + 2] = body.pos[i * 3 + 2] / H;
  }
  const J = (p) => [p[0] / H, (p[1] - y0) / H, p[2] / H];
  return { H, y0, n, pos, J };
}

function distToSeg(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  let s = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
  s = Math.max(0, Math.min(1, s));
  return Math.hypot(ap[0] - ab[0] * s, ap[1] - ab[1] * s, ap[2] - ab[2] * s);
}
const pct = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };

function build(body, hairs, sexName) {
  const { H, n, pos, J } = norm(body);
  const m = body.meta;
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const joints = {};
  for (const s of ["L", "R"]) {
    joints["S" + s] = J(m["shoulder" + s]); joints["E" + s] = J(m["elbow" + s]); joints["W" + s] = J(m["wrist" + s]); joints["H" + s] = J(m["hand" + s]);
  }
  // ひじ: 「ひじから先」に付いている頂点のうち、いちばん上の輪の重心(素材は二の腕と前腕の付き方がそこで切り替わる)
  // 両腕を横に伸ばした形の素材(tpose)は、書き出しの時に割り出したひじをそのまま使う
  for (const s of m.tpose ? [] : ["L", "R"]) {
    const bi = s === "L" ? 2 : 4;
    const lo = [];
    for (let i = 0; i < n; i++) if (body.w[i][bi] > 0.5) lo.push(P(i));
    const top = Math.max(...lo.map((q) => q[1]));
    const ring = lo.filter((q) => q[1] > top - 0.03);
    joints["E" + s] = [0, 1, 2].map((k) => ring.reduce((a2, q) => a2 + q[k], 0) / ring.length);
  }
  // 腕の太さ: その区間の頂点の重心を通る、関節どうしを結ぶ向きの線からの距離(まん中の値)。
  // 頂点は表面にあるので、これがほぼ半径になる。関節の位置が中心から少しずれていても太く出ない。
  const radius = (bi, a, b, lo, hi) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...ab), dir = ab.map((c) => c / l);
    const pts = [];
    for (let i = 0; i < n; i++) {
      if (body.w[i][bi] <= 0.6) continue;
      const q = P(i), u = ((q[0] - a[0]) * dir[0] + (q[1] - a[1]) * dir[1] + (q[2] - a[2]) * dir[2]) / l;
      if (u >= lo && u <= hi) pts.push(q);
    }
    if (pts.length < 4) return 0;
    const c = [0, 1, 2].map((k) => pts.reduce((s2, q) => s2 + q[k], 0) / pts.length);
    const d = pts.map((q) => { const v = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], t = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]; return Math.hypot(v[0] - dir[0] * t, v[1] - dir[1] * t, v[2] - dir[2] * t); });
    return pct(d, 0.5);
  };
  const rUp = (radius(1, joints.SL, joints.EL, -9, 9) + radius(3, joints.SR, joints.ER, -9, 9)) / 2;
  const rLo = (radius(2, joints.EL, joints.HL, -9, 0.75) + radius(4, joints.ER, joints.HR, -9, 0.75)) / 2 || rUp * 0.8;
  // 手は平たいので、前腕より少し細い棒として、手の中心から指先へ伸ばす(長さは body.ts)
  const rHand = rLo * 0.9;
  // 胴・脚の輪切り(腕を除く面の辺を細かく拾って、幅と前後の範囲を取る)
  const bands = BANDS.slice(0, -1).map((y, k) => ({ y0: y, y1: BANDS[k + 1], a: 0, z0: 9, z1: -9 }));
  const head = { x0: 9, x1: -9, y0: 9, y1: -9, z0: 9, z1: -9 };
  for (const t of body.tris) {
    const isArm = [t[0], t[1], t[2]].every((i) => body.w[i][0] < 0.5);
    if (isArm) continue;
    for (let e = 0; e < 3; e++) {
      const a = P(t[e]), b = P(t[(e + 1) % 3]);
      for (let s = 0; s <= 6; s++) {
        const q = [a[0] + ((b[0] - a[0]) * s) / 6, a[1] + ((b[1] - a[1]) * s) / 6, a[2] + ((b[2] - a[2]) * s) / 6];
        for (const bd of bands) if (q[1] >= bd.y0 && q[1] <= bd.y1) { bd.a = Math.max(bd.a, Math.abs(q[0])); bd.z0 = Math.min(bd.z0, q[2]); bd.z1 = Math.max(bd.z1, q[2]); }
        if (q[1] >= HEAD_FROM) { head.x0 = Math.min(head.x0, q[0]); head.x1 = Math.max(head.x1, q[0]); head.y0 = Math.min(head.y0, q[1]); head.y1 = Math.max(head.y1, q[1]); head.z0 = Math.min(head.z0, q[2]); head.z1 = Math.max(head.z1, q[2]); }
      }
    }
  }
  const topY = 1;
  const hairOut = hairs.map((h) => {
    const hn = h.pos.length / 3, hp = new Array(hn * 3);
    const dy = (m.height + HAIR_UP - h.max[1] - m.minY) / H, dz = HAIR_BACK / H + (head.z0 + head.z1) / 2;
    for (let i = 0; i < hn; i++) { hp[i * 3] = r4(h.pos[i * 3] / H); hp[i * 3 + 1] = r4(h.pos[i * 3 + 1] / H + dy); hp[i * 3 + 2] = r4(h.pos[i * 3 + 2] / H + dz); }
    const box = { c: [0, r4((h.min[1] + h.max[1]) / 2 / H + dy), r4((h.min[2] + h.max[2]) / 2 / H + dz)], r: [r4(Math.max(-h.min[0], h.max[0]) / H), r4((h.max[1] - h.min[1]) / 2 / H), r4((h.max[2] - h.min[2]) / 2 / H)] };
    return { pos: hp, tris: h.tris.flat(), box };
  });
  // 色分け。cat: 0=肌 1=上の服 2=下の服 3=靴 4=髪 / keep=true なら素材の色のまま(小物・ネクタイ・中のシャツなど)
  let mats, triMat;
  if (!body.matInfo) {
    mats = [{ cat: 0 }, { cat: 1 }, { cat: 2 }, { cat: 3 }, { cat: 4 }];
    triMat = body.tris.map((t) => body.mats[t[3]][0] === "S" ? (body.mats[t[3]] === "Skin" ? 0 : body.mats[t[3]] === "Shirt" ? 1 : 3) : body.mats[t[3]] === "Pants" ? 2 : 4);
  } else {
    const CAT = { skin: 0, top: 1, bottom: 2, shoes: 3, hair: 4, fixed: 5 };
    const area = new Array(body.matInfo.length).fill(0), lowY = new Array(body.matInfo.length).fill(9);
    for (const t of body.tris) {
      const a = P(t[0]), b = P(t[1]), c = P(t[2]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      area[t[3]] += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      lowY[t[3]] = Math.min(lowY[t[3]], a[1], b[1], c[1]);
    }
    mats = body.matInfo.map((mi, k) => {
      let cat = CAT[mi.cat] ?? 1;
      // 頭だけにある色分け(髪の色の名前でない髪)は髪。耳飾りなどの小物は素材の色のまま
      if (cat === 1 && lowY[k] > HEAD_FROM - 0.02) cat = /earring|gold/i.test(mi.name) ? 5 : 4;
      return { cat, name: mi.name, color: mi.color.map((c) => r4(toSrgb(c))), area: area[k] };
    });
    // 上の服・下の服・靴は、いちばん広い色分けだけを1人ずつの色にし、ほかは素材の色のまま
    for (const c of [1, 2, 3]) {
      const own = mats.filter((x) => x.cat === c);
      const main = own.reduce((a, x) => (!a || x.area > a.area ? x : a), null);
      for (const x of own) if (x !== main) x.keep = true;
    }
    // ワンピースやスーツ: 下の服と上の服が同じ色分けの名前(末尾の番号を除く)なら、上の服の色に合わせる
    const topMain = mats.find((x) => x.cat === 1 && !x.keep);
    const base = (n) => n.replace(/\.\d+$/, "");
    for (const x of mats) if (x.cat === 2 && topMain && base(x.name) === base(topMain.name)) { x.cat = 1; x.keep = false; }
    for (const x of mats) { if (x.cat === 5) x.keep = true; if (x.keep) x.cat = Math.min(x.cat, 4); delete x.area; delete x.name; }
    triMat = body.tris.map((t) => t[3]);
    // 頭の色分け(髪)の分を、計算用の髪の箱として頭の箱をそのまま使う
    hairOut.push({ pos: [], tris: [], box: null });
  }
  const mesh = {
    pos: pos.map(r4),
    w: body.w.flat(),
    tris: body.tris.map((t) => t.slice(0, 3)).flat(),
    mats, triMat,
    hair: hairOut.map((h) => ({ pos: h.pos, tris: h.tris })),
  };
  const shape = {
    joints: Object.fromEntries(Object.entries(joints).map(([k, v]) => [k, v.map(r4)])),
    rUp: r4(rUp), rLo: r4(rLo), rHand: r4(rHand),
    bands: bands.map((b) => [b.y0, b.y1, r4(b.a), r4((b.z0 + b.z1) / 2), r4((b.z1 - b.z0) / 2)]),
    head: { c: [r4((head.x0 + head.x1) / 2), r4((head.y0 + head.y1) / 2), r4((head.z0 + head.z1) / 2)], r: [r4((head.x1 - head.x0) / 2), r4((head.y1 - head.y0) / 2), r4((head.z1 - head.z0) / 2)] },
    hair: [],
  };
  const headBox = shape.head;
  shape.hair = hairOut.map((h) => h.box || headBox);
  console.log(sexName, "頂点", n, "三角", body.tris.length, "腕の太さ", shape.rUp, shape.rLo, shape.rHand, "頭", JSON.stringify(shape.head), "頂上", topY);
  console.log("  輪切り", JSON.stringify(shape.bands));
  return { mesh, shape };
}

const F = build(src.female, src.hairF, "female"), M = build(src.male, src.hairM, "male");
const EX = extra.map((b) => ({ name: b.name, sex: b.sex, ...build(b, [], b.name) }));
const meshes = { female: F.mesh, male: M.mesh }, shapes = { female: F.shape, male: M.shape }, models = [{ id: "female", sex: "female", ownHair: false }, { id: "male", sex: "male", ownHair: false }];
for (const e of EX) { meshes[e.name] = e.mesh; shapes[e.name] = e.shape; models.push({ id: e.name, sex: e.sex, ownHair: true }); }
const head = "// 自動で作ったファイル。手で直さない。作り方は scripts/best-position/assets/gen_body.mjs\n// 元の素材: LowPoly Posed Humans (Quaternius, CC0) https://opengameart.org/content/lowpoly-posed-humans\n" +
  (EX.length ? "// 元の素材: Ultimate Modular Men Pack / Ultimate Modular Women Pack (Quaternius, CC0) https://poly.pizza/bundle/Ultimate-Modular-Men-Pack-ZiH8muWqwQ https://poly.pizza/bundle/Ultimate-Modular-Women-Pack-aCBDXDdTNN\n" : "");
fs.writeFileSync("src/pages/best-position/bodyMesh.ts", head +
  "export interface BodyMat { cat: number; color?: number[]; keep?: boolean }\n" +
  "export interface BodyMesh { pos: number[]; w: number[]; tris: number[]; mats: BodyMat[]; triMat: number[]; hair: { pos: number[]; tris: number[] }[] }\n" +
  "export const BODY_MESH: Record<string, BodyMesh> = JSON.parse('" + JSON.stringify(meshes) + "');\n");
fs.writeFileSync("src/pages/best-position/sim/bodyShape.ts", head +
  "export interface Ell { c: number[]; r: number[] }\n" +
  "export interface BodyShape { joints: Record<string, number[]>; rUp: number; rLo: number; rHand: number; bands: number[][]; head: Ell; hair: Ell[] }\n" +
  "export const BODY_SHAPE: Record<string, BodyShape> = " + JSON.stringify(shapes, null, 1) + ";\n" +
  "/** 体の種類。ownHair=true は髪が体に付いている素材(髪型は選ばない) */\n" +
  "export const BODY_MODELS: { id: string; sex: \"female\" | \"male\"; ownHair: boolean }[] = " + JSON.stringify(models) + ";\n");
console.log("bodyMesh.ts", fs.statSync("src/pages/best-position/bodyMesh.ts").size, "bytes");
