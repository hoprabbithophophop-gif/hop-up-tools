// 駅長うさぎ：細身の白うさぎ、紺のフロックコート、制帽、真鍮のランタン
import * as THREE from "three";
import {
  Bag,
  addElementRig,
  fitCamera,
  lathe,
  makeContactShadow,
  makeFloorPatch,
  polishFloor,
  makeHalo,
  makeMaterials,
  orbitDir,
  type ElementInstance,
  type ElementType,
  type FrameInfo,
  type Shared,
} from "./common";

const FRAME_H = 2.3;
const FRAME_W = FRAME_H * (80 / 110);
const TARGET = new THREE.Vector3(0, 1.02, 0);
const BASE_DIR = new THREE.Vector3(0, 0.42, 1).normalize();
const FACE_YAW = 0.75; // 左右を向く時の角度

export function createRabbitType(shared: Shared): ElementType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const fur = bag.add(
    new THREE.MeshPhysicalMaterial({ color: 0xf3eee4, roughness: 0.62, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.45 }),
  );
  const innerEar = bag.add(new THREE.MeshPhysicalMaterial({ color: 0xd9a9a2, roughness: 0.6, sheen: 0.6, sheenColor: new THREE.Color(0xffe0dc) }));
  const coat = bag.add(
    new THREE.MeshPhysicalMaterial({ color: 0x233364, roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color(0x7d93d0), sheenRoughness: 0.5 }),
  );
  const coatDark = bag.add(new THREE.MeshStandardMaterial({ color: 0x151d36, roughness: 0.65 }));
  const visor = bag.add(new THREE.MeshPhysicalMaterial({ color: 0x07080c, roughness: 0.2, clearcoat: 1 }));
  const eye = bag.add(new THREE.MeshPhysicalMaterial({ color: 0x1a0f10, roughness: 0.1, clearcoat: 1 }));
  const nose = bag.add(new THREE.MeshStandardMaterial({ color: 0xc98a86, roughness: 0.5 }));
  const cream = bag.add(new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.6 }));

  const G = {
    sph: bag.add(new THREE.SphereGeometry(1, 32, 24)),
    sphLo: bag.add(new THREE.SphereGeometry(1, 16, 12)),
    cap: bag.add(new THREE.CapsuleGeometry(1, 1, 6, 14)),
    coat: bag.add(
      lathe(
        [[0, 0.44], [0.27, 0.44], [0.255, 0.5], [0.22, 0.66], [0.19, 0.8], [0.175, 0.92], [0.19, 1.02], [0.2, 1.08], [0.17, 1.14], [0.09, 1.18], [0, 1.19]],
        32,
      ),
    ),
    hat: bag.add(lathe([[0, 0], [0.14, 0], [0.145, 0.05], [0.165, 0.11], [0.17, 0.13], [0.0, 0.135]], 28)),
    band: bag.add(new THREE.CylinderGeometry(0.146, 0.142, 0.035, 28, 1, true)),
    peak: bag.add(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 24, 1, false, -Math.PI / 2, Math.PI)),
    badge: bag.add(new THREE.CircleGeometry(0.028, 16)),
    btn: bag.add(new THREE.SphereGeometry(0.014, 8, 6)),
    lanternBody: bag.add(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 6, 1)),
    lanternTop: bag.add(new THREE.ConeGeometry(0.065, 0.05, 6)),
    ring: bag.add(new THREE.TorusGeometry(0.025, 0.005, 6, 12)),
    frameBar: bag.add(new THREE.CylinderGeometry(0.004, 0.004, 0.115, 4)),
  };

  function create(el: HTMLElement): ElementInstance {
    const ibag = new Bag();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(22, 80 / 110, 0.1, 60);
    const rig = addElementRig(scene, { key: 4.2, rim: 2.8, hemi: 1.8 });

    const root = new THREE.Group(); // 向き
    scene.add(root);
    const body = new THREE.Group(); // 上下の揺れ
    root.add(body);
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      parent.add(m);
      return m;
    };

    // 脚（腰の位置で回す）
    const legs: THREE.Group[] = [];
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.075, 0.56, 0);
      body.add(hip);
      mesh(G.cap, coatDark, hip, 0, -0.24, 0, 0.048, 0.18, 0.048);
      // 足（うさぎの長い足先）
      mesh(G.sph, fur, hip, 0, -0.5, 0.07, 0.06, 0.04, 0.13);
      legs.push(hip);
    }
    // コート
    mesh(G.coat, coat, body, 0, 0, 0);
    // 裾の切れ込み（後ろの燕尾）
    mesh(G.cap, coat, body, -0.05, 0.5, -0.17, 0.05, 0.08, 0.025).rotation.z = 0.12;
    mesh(G.cap, coat, body, 0.05, 0.5, -0.17, 0.05, 0.08, 0.025).rotation.z = -0.12;
    // 襟元のクラバット
    mesh(G.sphLo, cream, body, 0, 1.1, 0.12, 0.06, 0.06, 0.04);
    // 真鍮のボタン（2列）
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) mesh(G.btn, M.brassLight, body, sx * 0.065, 0.95 - i * 0.12, 0.19 - i * 0.004 + (i === 2 ? 0.01 : 0));
    // 腕
    const arms: THREE.Group[] = [];
    for (const sx of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(sx * 0.2, 1.08, 0);
      body.add(sh);
      mesh(G.cap, coat, sh, 0, -0.2, 0, 0.045, 0.2, 0.045);
      mesh(G.sphLo, coat, sh, 0, -0.41, 0, 0.05, 0.03, 0.05); // 袖口
      mesh(G.sph, fur, sh, 0, -0.45, 0.005, 0.04, 0.045, 0.04); // 手
      sh.rotation.z = sx * 0.12;
      arms.push(sh);
    }
    // ランタン（右手に提げる）
    const lantern = new THREE.Group();
    lantern.position.set(0, -0.47, 0.01);
    arms[1].add(lantern);
    mesh(G.ring, M.brass, lantern, 0, -0.01, 0);
    const lb = new THREE.Group();
    lb.position.set(0, -0.11, 0);
    lantern.add(lb);
    mesh(G.lanternBody, M.lampGlass, lb, 0, 0, 0);
    mesh(G.lanternTop, M.brass, lb, 0, 0.08, 0);
    mesh(G.lanternBody, M.brass, lb, 0, -0.062, 0, 1.1, 0.12, 1.1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh(G.frameBar, M.brass, lb, Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05);
    }
    const halo = makeHalo(kit, ibag, 0xffc27a, 0.75, 1);
    lb.add(halo);
    const lampLight = new THREE.PointLight(0xffc27a, 1.4, 2, 2);
    lb.add(lampLight);

    // 頭
    const head = new THREE.Group();
    head.position.set(0, 1.33, 0.01);
    body.add(head);
    mesh(G.sph, fur, head, 0, 0, 0, 0.15, 0.165, 0.165);
    mesh(G.sph, fur, head, 0, -0.05, 0.11, 0.085, 0.07, 0.075); // 口元
    mesh(G.sph, fur, head, -0.035, -0.06, 0.15, 0.038, 0.035, 0.032);
    mesh(G.sph, fur, head, 0.035, -0.06, 0.15, 0.038, 0.035, 0.032);
    mesh(G.sphLo, nose, head, 0, -0.03, 0.182, 0.018, 0.013, 0.012);
    for (const sx of [-1, 1]) mesh(G.sph, eye, head, sx * 0.085, 0.02, 0.115, 0.022, 0.026, 0.018).rotation.y = sx * 0.5;
    // 耳（帽子の後ろから立つ、少し外へ）
    const ears: THREE.Group[] = [];
    for (const sx of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(sx * 0.06, 0.12, -0.06);
      e.rotation.z = -sx * 0.14;
      e.rotation.x = -0.12;
      head.add(e);
      mesh(G.sph, fur, e, 0, 0.3, 0, 0.055, 0.3, 0.03);
      mesh(G.sph, innerEar, e, 0, 0.3, 0.014, 0.034, 0.25, 0.018);
      ears.push(e);
    }
    // 制帽
    const hat = new THREE.Group();
    hat.position.set(0, 0.1, 0.015);
    hat.rotation.x = 0.1;
    head.add(hat);
    mesh(G.hat, coat, hat, 0, 0, 0);
    mesh(G.band, visor, hat, 0, 0.02, 0);
    mesh(G.peak, visor, hat, 0, 0.0, 0.03, 1, 1, 1.05).rotation.x = 0.18;
    const badge = mesh(G.badge, M.brassLight, hat, 0, 0.065, 0.152);
    badge.rotation.x = -0.18;

    // 足元の影
    // 改札のデッキと同じ磨いた石。重なっても目立たないよう薄く
    const floor = polishFloor(makeFloorPatch(kit, ibag, FRAME_W * 0.94, 2.0, 1.0), 0.6);
    scene.add(floor);
    const shadow = makeContactShadow(kit, ibag, 1.1, 0.9, 0.95);
    shadow.position.y = 0.002;
    scene.add(shadow);

    let yaw = el.dataset.facing === "left" ? -FACE_YAW : FACE_YAW;
    let walkPhase = 0;
    let walkAmt = 0;
    let twitch = 0;
    let nextTwitch = 2 + Math.random() * 3;
    const dir = new THREE.Vector3();

    return {
      scene,
      camera,
      update(f: FrameInfo) {
        orbitDir(BASE_DIR, f.orbitYaw, f.orbitPitch, dir);
        fitCamera(camera, f.w / f.h, FRAME_W, FRAME_H, TARGET, dir);
        camera.updateMatrixWorld();
        rig.align(camera, TARGET);

        const targetYaw = el.dataset.facing === "left" ? -FACE_YAW : FACE_YAW;
        const walking = el.dataset.walking === "true";
        if (f.reduced) {
          yaw = targetYaw;
          walkAmt = 0;
        } else {
          yaw += (targetYaw - yaw) * Math.min(1, f.dt * 8);
          walkAmt += ((walking ? 1 : 0) - walkAmt) * Math.min(1, f.dt * 6);
          walkPhase += f.dt * 9 * walkAmt;
        }
        root.rotation.y = yaw;
        // 振り向きの間の跳ねるうさぎ：脚を後ろへ縮め、腕を少し前へ（動きを減らす設定では跳ねるうさぎは出ない）
        if (el.dataset.hop === "true") {
          legs[0].rotation.x = legs[1].rotation.x = -0.75;
          arms[0].rotation.x = -0.5;
          arms[1].rotation.x = -0.35;
          lantern.rotation.x = 0.35;
          body.position.y = 0;
          body.rotation.z = 0;
          ears[0].rotation.x = ears[1].rotation.x = -0.4;
          return;
        }
        ears[0].rotation.x = ears[1].rotation.x = -0.12;
        const s = Math.sin(walkPhase);
        // 歩き：脚と腕を交互に、体を上下
        legs[0].rotation.x = s * 0.55 * walkAmt;
        legs[1].rotation.x = -s * 0.55 * walkAmt;
        arms[0].rotation.x = -s * 0.4 * walkAmt;
        arms[1].rotation.x = s * 0.15 * walkAmt - 0.1;
        lantern.rotation.x = -arms[1].rotation.x + Math.sin(walkPhase + 0.8) * 0.2 * walkAmt;
        body.position.y = Math.abs(Math.cos(walkPhase)) * 0.035 * walkAmt;
        body.rotation.z = s * 0.025 * walkAmt;
        // 待機：呼吸と耳のぴくり
        if (!f.reduced) {
          const br = Math.sin(f.t * 1.6) * (1 - walkAmt);
          body.scale.set(1 + br * 0.004, 1 + br * 0.008, 1 + br * 0.004);
          head.rotation.x = Math.sin(f.t * 0.7) * 0.03;
          nextTwitch -= f.dt;
          if (nextTwitch < 0) {
            twitch = 1;
            nextTwitch = 3 + Math.random() * 4;
          }
          twitch = Math.max(0, twitch - f.dt * 4);
          const tw = Math.sin(twitch * Math.PI * 3) * twitch * 0.25;
          ears[0].rotation.z = 0.14 + tw;
          ears[1].rotation.z = -0.14 + walkAmt * Math.sin(walkPhase * 2) * 0.05;
          lampLight.intensity = 1.4 + Math.sin(f.t * 9) * Math.sin(f.t * 4.3) * 0.15;
        } else {
          body.scale.set(1, 1, 1);
          head.rotation.x = 0;
        }
      },
      dispose() {
        ibag.dispose();
      },
    };
  }
  return { create, dispose: () => bag.dispose() };
}
