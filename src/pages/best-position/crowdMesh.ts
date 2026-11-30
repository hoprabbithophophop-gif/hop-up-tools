// 観客と自分の体の絵。配布されている人型の素材(bodyMesh.ts)を、1人ずつの身長・肩幅・髪・構え・服の色に合わせて形にする。
// 関節の位置は sim/body.ts が決めた値をそのまま使う(見え方の計算と同じ値)。
// 観客は全員ぶんを1つの形にまとめて描く(曲の間じゅう構えは変わらないので、組み立ては最初の1回だけ)。
import * as THREE from "three";
import { BODY_MESH } from "./bodyMesh";
import type { BodyMesh } from "./bodyMesh";
import { BODY_SHAPE, bodyOfPerson } from "./sim/body";
import type { Body, ModelId } from "./sim/body";
import type { Placed } from "./sim/model";

// 色分けの種類(bodyMesh.ts の mats[].cat): 0=肌 1=上の服 2=下の服 3=靴 4=髪。keep の色分けは素材の色のまま
const SKINS = [0xd9b596, 0xcfa684, 0xe0c0a2, 0xc49a76];
const SHIRTS = [0x22252b, 0x3a3f4a, 0x1d2a44, 0x5b5f66, 0xe4e4e0, 0x8a7f6d, 0x2d3b2f, 0x6b2f3a, 0xbfc5cc, 0xf2f1ec, 0x4b6584, 0xa9b7c6, 0xc9b79c, 0x30343b];
const PANTS = [0x1b1d22, 0x23304a, 0x2f3a55, 0x3b3f47, 0x6b6558, 0x15161a, 0x4a4f5a, 0xb7ab95];
const SHOES = [0x15161a, 0xe9e9e6, 0x3a2a1c, 0x2b2e36];
const HAIRS = [0x16130f, 0x241a12, 0x1c1c1c, 0x3a2a1c, 0x16130f, 0x4a3524];
/** 自分の体の色(特定の好みを混ぜない、暗い無地) */
const ME_COLORS = [0xd9b596, 0x2b2e36, 0x1f2126, 0x15161a, 0x1c1c1c];

interface Tmpl {
  /** 色分けごとの種類と、素材の色(keep の時だけ使う) */
  cats: number[]; keepColor: (number[] | null)[];
  /** 色分けの境目で頂点を分けた後の、元の頂点番号と色分け */
  src: Uint16Array; mat: Uint8Array;
  pos: Float32Array; w: Float32Array;
  index: Uint32Array;
  hair: { pos: Float32Array; index: Uint32Array }[];
  nVert: number;
}

function prep(model: ModelId): Tmpl {
  const m: BodyMesh = BODY_MESH[model];
  const head = BODY_SHAPE[model].head;
  const triMat = m.triMat.slice();
  if (model === "male") {
    // 素材の男性の髪は前と上だけなので、頭の後ろ・横・上の肌を髪の色にして、短い髪に見せる
    for (let t = 0; t < triMat.length; t++) {
      if (m.mats[triMat[t]].cat !== 0) continue;
      let cy = 0, cz = 0;
      for (let k = 0; k < 3; k++) { cy += m.pos[m.tris[t * 3 + k] * 3 + 1] / 3; cz += m.pos[m.tris[t * 3 + k] * 3 + 2] / 3; }
      const up = (cy - head.c[1]) / head.r[1], back = (cz - head.c[2]) / head.r[2];
      if (up > 0.72 || (up > -0.35 && back > 0.1) || (up > -0.75 && back > 0.55)) triMat[t] = m.mats.findIndex((x) => x.cat === 4 && !x.keep);
    }
  }
  const key = new Map<number, number>();
  const src: number[] = [], mat: number[] = [];
  const index = new Uint32Array(m.tris.length);
  for (let t = 0; t < triMat.length; t++) {
    for (let k = 0; k < 3; k++) {
      const v = m.tris[t * 3 + k], id = v * 16 + triMat[t];
      let n = key.get(id);
      if (n === undefined) { n = src.length; key.set(id, n); src.push(v); mat.push(triMat[t]); }
      index[t * 3 + k] = n;
    }
  }
  return {
    cats: m.mats.map((x) => x.cat), keepColor: m.mats.map((x) => (x.keep && x.color ? x.color : null)),
    src: Uint16Array.from(src), mat: Uint8Array.from(mat), pos: Float32Array.from(m.pos), w: Float32Array.from(m.w), index,
    hair: m.hair.map((h) => ({ pos: Float32Array.from(h.pos), index: Uint32Array.from(h.tris) })),
    nVert: src.length,
  };
}
const tmpls = new Map<ModelId, Tmpl>();
function tmplOf(model: ModelId): Tmpl {
  let t = tmpls.get(model);
  if (!t) { t = prep(model); tmpls.set(model, t); }
  return t;
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
const m1 = [new THREE.Matrix3(), new THREE.Matrix3()], m2 = [new THREE.Matrix3(), new THREE.Matrix3()];
const m4 = new THREE.Matrix4();

/** 体1人ぶんの頂点を out に書く(会場の座標)。書いた頂点の数を返す */
function skin(body: Body, x: number, y0: number, z: number, out: Float32Array, at: number): number {
  const t = tmplOf(body.model), rest = BODY_SHAPE[body.model].joints, u = body.uj;
  const h = body.h, wx = h * body.wk;
  const R = [rest.SL, rest.EL, rest.HL, rest.SR, rest.ER, rest.HR];
  for (let s = 0; s < 2; s++) {
    const S = R[s * 3], E = R[s * 3 + 1], H = R[s * 3 + 2], o = s * 9;
    va.set(E[0] - S[0], E[1] - S[1], E[2] - S[2]).normalize();
    vb.set(u[o + 3] - u[o], u[o + 4] - u[o + 1], u[o + 5] - u[o + 2]).normalize();
    qa.setFromUnitVectors(va, vb);
    m1[s].setFromMatrix4(m4.makeRotationFromQuaternion(qa));
    va.set(H[0] - E[0], H[1] - E[1], H[2] - E[2]).normalize().applyQuaternion(qa);
    vb.set(u[o + 6] - u[o + 3], u[o + 7] - u[o + 4], u[o + 8] - u[o + 5]).normalize();
    qb.setFromUnitVectors(va, vb).multiply(qa);
    m2[s].setFromMatrix4(m4.makeRotationFromQuaternion(qb));
  }
  for (let i = 0; i < t.nVert; i++) {
    const v = t.src[i], px = t.pos[v * 3], py = t.pos[v * 3 + 1], pz = t.pos[v * 3 + 2];
    const wb = t.w[v * 5];
    let ox = px * wb, oy = py * wb, oz = pz * wb;
    for (let s = 0; s < 2; s++) {
      const wu = t.w[v * 5 + 1 + s * 2], wl = t.w[v * 5 + 2 + s * 2];
      if (wu <= 0 && wl <= 0) continue;
      const S = R[s * 3], E = R[s * 3 + 1], o = s * 9;
      if (wu > 0) {
        vc.set(px - S[0], py - S[1], pz - S[2]).applyMatrix3(m1[s]);
        ox += (u[o] + vc.x) * wu; oy += (u[o + 1] + vc.y) * wu; oz += (u[o + 2] + vc.z) * wu;
      }
      if (wl > 0) {
        vc.set(px - E[0], py - E[1], pz - E[2]).applyMatrix3(m2[s]);
        ox += (u[o + 3] + vc.x) * wl; oy += (u[o + 4] + vc.y) * wl; oz += (u[o + 5] + vc.z) * wl;
      }
    }
    const k = (at + i) * 3;
    out[k] = x + ox * wx; out[k + 1] = y0 + oy * h; out[k + 2] = z + oz * h;
  }
  // 髪(頭の中心から hairK 倍にふくらませる)
  const hr = t.hair[body.hair], hc = BODY_SHAPE[body.model].head.c, hk = body.hairK;
  const n = hr.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const k = (at + t.nVert + i) * 3;
    out[k] = x + (hc[0] + (hr.pos[i * 3] - hc[0]) * hk) * wx;
    out[k + 1] = y0 + (hc[1] + (hr.pos[i * 3 + 1] - hc[1]) * hk) * h;
    out[k + 2] = z + (hc[2] + (hr.pos[i * 3 + 2] - hc[2]) * hk) * h;
  }
  return t.nVert + n;
}

function vertCount(body: Body): number { const t = tmplOf(body.model); return t.nVert + t.hair[body.hair].pos.length / 3; }
function indexCount(body: Body): number { const t = tmplOf(body.model); return t.index.length + t.hair[body.hair].index.length; }
function writeIndex(body: Body, out: Uint32Array, at: number, base: number): number {
  const t = tmplOf(body.model), hr = t.hair[body.hair];
  for (let i = 0; i < t.index.length; i++) out[at + i] = base + t.index[i];
  for (let i = 0; i < hr.index.length; i++) out[at + t.index.length + i] = base + t.nVert + hr.index[i];
  return t.index.length + hr.index.length;
}
const col = new THREE.Color();
/** 色を書く。palette は [肌, 上の服, 下の服, 靴, 髪] */
function writeColors(body: Body, palette: number[], out: Uint8Array, probe: Uint8Array | null, at: number) {
  const t = tmplOf(body.model);
  const total = vertCount(body);
  for (let i = 0; i < total; i++) {
    const mi = i < t.nVert ? t.mat[i] : -1;
    const kc = mi >= 0 ? t.keepColor[mi] : null;
    if (kc) col.setRGB(kc[0], kc[1], kc[2]);
    else col.setHex(palette[mi >= 0 ? t.cats[mi] : 4]);
    const k = (at + i) * 3;
    out[k] = Math.round(col.r * 255); out[k + 1] = Math.round(col.g * 255); out[k + 2] = Math.round(col.b * 255);
    if (probe) {
      // 確認用の色: 体=赤、上げている腕=赤紫
      let arm = false;
      if (i < t.nVert) {
        const v = t.src[i];
        arm = (body.up[0] && t.w[v * 5 + 1] + t.w[v * 5 + 2] > 0.5) || (body.up[1] && t.w[v * 5 + 3] + t.w[v * 5 + 4] > 0.5);
      }
      probe[k] = 255; probe[k + 1] = 0; probe[k + 2] = arm ? 255 : 0;
    }
  }
}
function paletteOf(body: Body): number[] {
  const n = Math.floor(body.tone * 1e6);
  const pick = (arr: number[], salt: number) => arr[(n * 31 + salt * 7919 + Math.floor(body.tone * salt * 997)) % arr.length];
  return [pick(SKINS, 3), pick(SHIRTS, 5), pick(PANTS, 7), pick(SHOES, 11), pick(HAIRS, 13)];
}

export interface Crowd {
  mesh: THREE.Mesh;
  /** 観客ごとの、三角の番号の範囲(spotId → [始まり, 数]) */
  ranges: Map<number, [number, number]>;
  color: THREE.BufferAttribute;
  probeColor: THREE.BufferAttribute;
  triangles: number;
}

/** 観客全員ぶんを1つの形にまとめる */
export function buildCrowd(placed: Placed[]): Crowd {
  let nv = 0, ni = 0;
  const bodies = placed.map((p) => bodyOfPerson(p));
  for (const b of bodies) { nv += vertCount(b); ni += indexCount(b); }
  const pos = new Float32Array(nv * 3), color = new Uint8Array(nv * 3), probe = new Uint8Array(nv * 3), index = new Uint32Array(ni);
  const ranges = new Map<number, [number, number]>();
  let v = 0, i = 0;
  placed.forEach((p, k) => {
    const b = bodies[k];
    writeColors(b, paletteOf(b), color, probe, v);
    const n = writeIndex(b, index, i, v);
    ranges.set(p.spotId, [i, n]);
    v += skin(b, p.x, p.floorY, p.z, pos, v);
    i += n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const ca = new THREE.BufferAttribute(color, 3, true), pa = new THREE.BufferAttribute(probe, 3, true);
  g.setAttribute("color", ca);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.addGroup(0, ni, 0);
  const mesh = new THREE.Mesh(g, [new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })]);
  mesh.frustumCulled = false;
  return { mesh, ranges, color: ca, probeColor: pa, triangles: ni / 3 };
}

/** 観客のうち1人を描かない(-1 で全員描く) */
export function hideInCrowd(c: Crowd, spotId: number) {
  const g = c.mesh.geometry, total = g.index!.count;
  g.clearGroups();
  const r = c.ranges.get(spotId);
  if (!r) { g.addGroup(0, total, 0); return; }
  if (r[0] > 0) g.addGroup(0, r[0], 0);
  if (r[0] + r[1] < total) g.addGroup(r[0] + r[1], total - r[0] - r[1], 0);
}

/** 自分の体(1人ぶん。構えが変わるたびに形を作り直す) */
export class OneBody {
  readonly mesh: THREE.Mesh;
  private model: ModelId;
  private pos: Float32Array;
  /** true なら観客と同じく1人ずつの色、false なら自分の体の色 */
  private crowdColors: boolean;
  constructor(model: ModelId, crowdColors = false) {
    this.model = model;
    this.crowdColors = crowdColors;
    const t = tmplOf(model);
    const hairMax = Math.max(...t.hair.map((h) => h.pos.length / 3));
    this.pos = new Float32Array((t.nVert + hairMax) * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array((t.nVert + hairMax) * 3), 3, true));
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  private drawn = "";
  update(body: Body | null, x: number, y0: number, z: number) {
    if (!body || body.model !== this.model) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    const g = this.mesh.geometry;
    const key = `${body.hair}|${body.tone}`;
    if (key !== this.drawn) {
      this.drawn = key;
      const idx = new Uint32Array(indexCount(body));
      writeIndex(body, idx, 0, 0);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      const ca = g.getAttribute("color") as THREE.BufferAttribute;
      writeColors(body, this.crowdColors ? paletteOf(body) : ME_COLORS, ca.array as Uint8Array, null, 0);
      ca.needsUpdate = true;
    }
    skin(body, x, y0, z, this.pos, 0);
    g.getAttribute("position").needsUpdate = true;
  }
}
