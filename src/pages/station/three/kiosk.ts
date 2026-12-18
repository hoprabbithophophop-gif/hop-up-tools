// 案内端末：鋳鉄の台座に真鍮枠の画面
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  Bag,
  addElementRig,
  fitCamera,
  lathe,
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

const FRAME_H = 2.15;
const FRAME_W = FRAME_H * (70 / 120);
const TARGET = new THREE.Vector3(0, 1.0, 0);
const BASE_DIR = new THREE.Vector3(0.3, 0.45, 1).normalize();

export function createKioskType(shared: Shared): ElementType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const G = {
    pedestal: bag.add(
      lathe(
        [[0, 0], [0.34, 0], [0.34, 0.06], [0.28, 0.1], [0.24, 0.16], [0.13, 0.26], [0.1, 0.36], [0.085, 0.4], [0.085, 1.12], [0.11, 1.16], [0.16, 1.22], [0.16, 1.26], [0, 1.26]],
        28,
      ),
    ),
    ring: bag.add(new THREE.TorusGeometry(0.095, 0.014, 6, 24).rotateX(Math.PI / 2)),
    head: bag.add(new RoundedBoxGeometry(0.62, 0.5, 0.12, 3, 0.03)),
    frame: bag.add(new RoundedBoxGeometry(0.56, 0.44, 0.03, 2, 0.012)),
    screen: bag.add(new THREE.PlaneGeometry(0.48, 0.36)),
    rivet: bag.add(new THREE.SphereGeometry(0.012, 6, 4)),
    cap: bag.add(new RoundedBoxGeometry(0.68, 0.045, 0.17, 2, 0.015)),
  };

  function create(el: HTMLElement): ElementInstance {
    const ibag = new Bag();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(24, 70 / 120, 0.1, 60);
    const rig = addElementRig(scene, { rim: 3.2 });
    const screenMat = ibag.add(
      new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kit.screen, emissiveIntensity: 1.2, roughness: 0.15 }),
    );
    const g = new THREE.Group();
    scene.add(g);
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    mesh(G.pedestal, M.iron, g, 0, 0, 0);
    mesh(G.ring, M.brass, g, 0, 0.4, 0);
    mesh(G.ring, M.brass, g, 0, 1.12, 0);
    // 画面の頭（少し上を向く）
    const head = new THREE.Group();
    head.position.set(0, 1.5, 0);
    head.rotation.x = -0.22;
    g.add(head);
    mesh(G.head, M.iron, head, 0, 0, 0);
    mesh(G.frame, M.brass, head, 0, 0, 0.055);
    mesh(G.screen, screenMat, head, 0, 0, 0.072);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) mesh(G.rivet, M.brassLight, head, sx * 0.25, sy * 0.19, 0.073);
    // 上の小さなひさし（真鍮）
    mesh(G.cap, M.brass, head, 0, 0.265, 0.01);
    const halo = makeHalo(kit, ibag, 0x9fc0ff, 0.95, 0.35);
    halo.position.set(0, 0, 0.12);
    head.add(halo);
    const warm = makeHalo(kit, ibag, 0xffcf8a, 0.5, 0.25);
    warm.position.set(0, 0.22, 0.1);
    head.add(warm);
    const floor = makeFloorPatch(kit, ibag, FRAME_W * 0.92, 2.0, 0.5);
    scene.add(floor);
    const sh = makeContactShadow(kit, ibag, 1.0, 0.8, 0.85);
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
        const glow = el.dataset.glow === "true";
        const k = glow && !f.reduced ? 0.5 + 0.5 * Math.sin(f.t * 1.4) : glow ? 0.7 : 0.25;
        screenMat.emissiveIntensity = 0.8 + k * 0.9;
        (halo.material as THREE.SpriteMaterial).opacity = 0.15 + k * 0.4;
      },
      dispose() {
        ibag.dispose();
      },
    };
  }
  return { create, dispose: () => bag.dispose() };
}
