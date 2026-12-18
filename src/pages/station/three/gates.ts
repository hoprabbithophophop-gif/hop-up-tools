// 改札：腰の高さの細い鉄の筐体4台（3通路）。真鍮の天板、短いガラスと真鍮の扉、小さな暖色の表示灯
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  Bag,
  addElementRig,
  fitCamera,
  makeContactShadow,
  makeDeck,
  makeHalo,
  makeMaterials,
  orbitDir,
  type ElementInstance,
  type ElementType,
  type FrameInfo,
  type Shared,
} from "./common";

const CAB_W = 0.24;
const LANE = 0.82;
const CAB_H = 1.0;
const CAB_D = 1.2;
const TOTAL = CAB_W * 4 + LANE * 3;
const FRAME_W = TOTAL + 1.0;
const FRAME_H = FRAME_W / (320 / 110);
const TARGET = new THREE.Vector3(0, 0.42, 0.2);
// 背景と同じくらい見下ろす
const BASE_DIR = new THREE.Vector3(0, 0.46, 1).normalize();

export interface GatesType extends ElementType {
  buildModel(ibag: Bag): { group: THREE.Group; lights: THREE.Sprite[] };
}
export const GATES_TOTAL_W = TOTAL;
export const GATES_DEPTH = CAB_D;

export function createGatesType(shared: Shared): GatesType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const body = bag.add(
    new THREE.MeshPhysicalMaterial({ color: 0x1d2433, metalness: 0.55, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.25, map: kit.grime }),
  );
  const glassTop = bag.add(new THREE.MeshPhysicalMaterial({ color: 0x0a0d14, metalness: 0.2, roughness: 0.12, clearcoat: 1 }));
  const flapMat = bag.add(
    new THREE.MeshPhysicalMaterial({
      color: 0x6a5434,
      emissive: 0x2a1806,
      metalness: 0.1,
      roughness: 0.15,
      transparent: true,
      opacity: 0.45,
      clearcoat: 1,
      depthWrite: false,
    }),
  );
  const indicator = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff9a40, emissiveIntensity: 1.0 }));
  const G = {
    cab: bag.add(new RoundedBoxGeometry(CAB_W, CAB_H - 0.035, CAB_D, 3, 0.05)),
    plate: bag.add(new RoundedBoxGeometry(CAB_W + 0.04, 0.035, CAB_D + 0.04, 2, 0.012)),
    reader: bag.add(new RoundedBoxGeometry(CAB_W - 0.06, 0.01, 0.2, 2, 0.004)),
    band: bag.add(new THREE.BoxGeometry(1, 1, 1)),
    flap: bag.add(new RoundedBoxGeometry(0.3, 0.3, 0.022, 2, 0.01).translate(0.15, 0, 0)),
    light: bag.add(new THREE.SphereGeometry(0.03, 12, 8)),
  };

  // 改札4台の形だけ（床と手すりは含まない）。中心は x=0、床は y=0
  function buildModel(ibag: Bag) {
    const g = new THREE.Group();
    const lights: THREE.Sprite[] = [];
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      g.add(m);
      return m;
    };
    const shAll = makeContactShadow(kit, ibag, TOTAL + 0.6, CAB_D + 0.9, 0.6);
    shAll.position.y = 0.004;
    g.add(shAll);

    for (let i = 0; i < 4; i++) {
      const x = -TOTAL / 2 + CAB_W / 2 + i * (CAB_W + LANE);
      const sh = makeContactShadow(kit, ibag, CAB_W * 2.4, CAB_D * 1.35, 0.85);
      sh.position.set(x, 0.006, 0);
      g.add(sh);
      add(G.cab, body, x, (CAB_H - 0.035) / 2, 0);
      // 真鍮の天板と、手前寄りの読み取り面
      add(G.plate, M.brass, x, CAB_H - 0.0175, 0);
      add(G.reader, glassTop, x, CAB_H + 0.004, CAB_D / 2 - 0.2);
      // 前面：真鍮の細い帯と表示灯
      add(G.band, M.brass, x, CAB_H - 0.12, CAB_D / 2 + 0.002, CAB_W - 0.02, 0.016, 0.006);
      add(G.band, M.brass, x, 0.06, CAB_D / 2 + 0.002, CAB_W - 0.01, 0.03, 0.006);
      add(G.light, indicator, x, CAB_H - 0.2, CAB_D / 2 + 0.004, 1, 1, 0.4);
      const h = makeHalo(kit, ibag, 0xffb46a, 0.22, 0.75);
      h.position.set(x, CAB_H - 0.2, CAB_D / 2 + 0.04);
      g.add(h);
      lights.push(h);
      // 足元の真鍮の台
      add(G.band, M.brass, x, 0.01, 0, CAB_W + 0.05, 0.02, CAB_D + 0.05);
      // 通路の扉（左右から短く伸びる、閉じかけ）
      if (i < 3) {
        for (const side of [-1, 1]) {
          const fx = x + CAB_W / 2 + (side < 0 ? 0 : LANE);
          const f = add(G.flap, flapMat, fx, 0.62, 0.05);
          f.rotation.y = side < 0 ? -0.12 : Math.PI + 0.12;
          const edge = new THREE.Mesh(G.band, M.brass);
          edge.position.set(0.15, 0.15, 0);
          edge.scale.set(0.3, 0.014, 0.03);
          f.add(edge);
          const edge2 = new THREE.Mesh(G.band, M.brass);
          edge2.position.set(0.3, 0, 0);
          edge2.scale.set(0.014, 0.3, 0.03);
          f.add(edge2);
        }
      }
    }

    return { group: g, lights };
  }

  function create(_el: HTMLElement): ElementInstance {
    const ibag = new Bag();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(12, 2.9, 0.1, 200);
    const rig = addElementRig(scene);
    const { group: g, lights } = buildModel(ibag);
    scene.add(g);
    // デッキの床と、奥の縁のガラスの手すり（その先に下のホームが見える）
    scene.add(makeDeck(kit, ibag, { w: FRAME_W * 0.95, near: 0.9, edge: -0.95, railH: 0.62 }));

    const dir = new THREE.Vector3();
    return {
      scene,
      camera,
      update(f: FrameInfo) {
        orbitDir(BASE_DIR, f.orbitYaw, f.orbitPitch, dir);
        fitCamera(camera, f.w / f.h, FRAME_W, FRAME_H, TARGET, dir);
        camera.updateMatrixWorld();
        rig.align(camera, TARGET);
        if (!f.reduced) {
          lights.forEach((s, i) => {
            (s.material as THREE.SpriteMaterial).opacity = 0.65 + 0.12 * Math.sin(f.t * 1.3 + i * 1.7);
          });
        }
      },
      dispose() {
        ibag.dispose();
      },
    };
  }
  return { create, buildModel, dispose: () => bag.dispose() };
}
