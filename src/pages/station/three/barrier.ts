// 工事中の柵：使い込んだ赤とクリームの縞の木製バリケード＋小さな吊りランタン
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  Bag,
  addElementRig,
  fitCamera,
  makeContactShadow,
  makeFloorPatch,
  makeHalo,
  makeMaterials,
  orbitDir,
  type ElementInstance,
  type ElementType,
  type FrameInfo,
  type Shared,
} from "./common";

const FRAME_W = 2.95;
const FRAME_H = FRAME_W / (200 / 80);
const TARGET = new THREE.Vector3(0, 0.53, 0);
const BASE_DIR = new THREE.Vector3(-0.2, 0.42, 1).normalize();

export interface BarrierType extends ElementType {
  buildModel(ibag: Bag, withLight?: boolean): { group: THREE.Group; animate(t: number): void };
}

export function createBarrierType(shared: Shared): BarrierType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const stripe = bag.add(new THREE.MeshStandardMaterial({ map: kit.stripes, roughness: 0.75, metalness: 0 }));
  const wood = bag.add(new THREE.MeshStandardMaterial({ color: 0x5a3c24, map: kit.wood, roughness: 0.85 }));
  const G = {
    plank: bag.add(new RoundedBoxGeometry(2.1, 0.22, 0.05, 2, 0.012)),
    plankLo: bag.add(new RoundedBoxGeometry(1.7, 0.14, 0.045, 2, 0.01)),
    leg: bag.add(new RoundedBoxGeometry(0.07, 1.0, 0.06, 2, 0.01)),
    box: bag.add(new THREE.BoxGeometry(1, 1, 1)),
    lantern: bag.add(new THREE.CylinderGeometry(0.06, 0.055, 0.13, 6)),
    top: bag.add(new THREE.ConeGeometry(0.08, 0.06, 6)),
    ring: bag.add(new THREE.TorusGeometry(0.025, 0.006, 6, 12)),
    chain: bag.add(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 4)),
  };
  // 縞を板の長さに合わせる（左右の端は少しずらして使い込み感）
  const uvFix = (geo: THREE.BufferGeometry) => {
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.98 + 0.01);
  };
  uvFix(G.plank);
  uvFix(G.plankLo);

  // 柵の形だけ（床・影は含まない）。幅は約 1.8、床は y=0
  function buildModel(ibag: Bag, withLight = true) {
    const g = new THREE.Group();
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    mesh(G.plank, stripe, g, 0, 0.86, 0.06).rotation.z = 0.008;
    mesh(G.plankLo, stripe, g, 0, 0.42, 0.06).rotation.z = -0.01;
    // 両端の A 字の脚
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const l = mesh(G.leg, wood, g, sx * 0.82, 0.48, sz * 0.13);
        l.rotation.x = sz * 0.26;
      }
      const brace = mesh(G.box, wood, g, sx * 0.82, 0.25, 0);
      brace.scale.set(0.05, 0.05, 0.42);
      mesh(G.box, M.iron, g, sx * 0.82, 0.92, 0.01).scale.set(0.09, 0.09, 0.09);
    }
    // 吊りランタン（上の板の下、右寄り）
    const pivot = new THREE.Group();
    pivot.position.set(0.45, 0.74, 0.12);
    g.add(pivot);
    mesh(G.ring, M.brass, pivot, 0, 0, 0);
    mesh(G.chain, M.iron, pivot, 0, -0.07, 0);
    const lb = new THREE.Group();
    lb.position.set(0, -0.2, 0);
    pivot.add(lb);
    mesh(G.lantern, M.lampGlass, lb, 0, 0, 0);
    mesh(G.top, M.brass, lb, 0, 0.095, 0);
    mesh(G.box, M.brass, lb, 0, -0.072, 0).scale.set(0.12, 0.02, 0.12);
    const halo = makeHalo(kit, ibag, 0xffb46a, 0.55, 0.9);
    lb.add(halo);
    const pl = withLight ? new THREE.PointLight(0xffb46a, 0.6, 1.4, 2) : null;
    if (pl) lb.add(pl);
    const seed = Math.random() * 10;
    // 吊りランタンの揺れとちらつき
    const animate = (t: number) => {
      pivot.rotation.z = Math.sin(t * 1.1 + seed) * 0.06;
      const fl = 0.9 + Math.sin(t * 8 + seed) * Math.sin(t * 3.7) * 0.1;
      if (pl) pl.intensity = 0.6 * fl;
      (halo.material as THREE.SpriteMaterial).opacity = 0.85 * fl;
    };
    return { group: g, animate };
  }

  function create(_el: HTMLElement): ElementInstance {
    const ibag = new Bag();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(24, 2.5, 0.1, 60);
    const rig = addElementRig(scene);
    const { group: g, animate } = buildModel(ibag);
    scene.add(g);
    const floor = makeFloorPatch(kit, ibag, FRAME_W * 0.94, 2.4, 0.6);
    scene.add(floor);
    const sh = makeContactShadow(kit, ibag, 2.6, 0.9, 0.85);
    sh.position.y = 0.002;
    scene.add(sh);

    const dir = new THREE.Vector3();
    return {
      scene,
      camera,
      update(f: FrameInfo) {
        orbitDir(BASE_DIR, f.orbitYaw, f.orbitPitch, dir);
        fitCamera(camera, f.w / f.h, FRAME_W, FRAME_H, TARGET, dir);
        camera.updateMatrixWorld();
        rig.align(camera, TARGET);
        if (!f.reduced) animate(f.t);
      },
      dispose() {
        ibag.dispose();
      },
    };
  }
  return { create, buildModel, dispose: () => bag.dispose() };
}
