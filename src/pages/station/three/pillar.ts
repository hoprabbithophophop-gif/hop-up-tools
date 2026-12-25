// お店側（形3）の店1軒: 石の柱と、その面の電照の広告。灯りは足さない（灯りの数が替わると全部の描き方が作り直しになる）
import * as THREE from "three";
import { PANEL_H, PANEL_W, PILLAR, panelMid, panelScale } from "../pillarShape";
import { SHOP_SHOT_BY_PAINT } from "../shopShots";
import { Bag, makeContactShadow, makeHalo, setColorSafe, type Shared } from "./common";
import { loadShot } from "./shop";

export interface Pillar {
  group: THREE.Group;
  applyColor(c: string): void;
  /** 写真の明るさ。k は主役の割合（1 = 主役）。脇の白い広告が、暗い絵の主役より目立たないようにする */
  light(k: number): void;
  /** 箱の高さ（柱の幅 1.6 に対して） */
  fit(h: number): void;
}

const HERO_LIGHT = 0.86;
const SIDE_LIGHT = 0.15;

/** 6軒で同じ石・枠を使い回す */
export function createPillars(shared: Shared, bag: Bag, n: number): Pillar[] {
  const { kit } = shared;
  const { W, TALL, DEPTH, FOOT, OUT, JOINT, PW, PH, MAT } = PILLAR;
  const box = bag.add(new THREE.BoxGeometry(1, 1, 1));
  const plane = bag.add(new THREE.PlaneGeometry(1, 1));
  const stone = bag.add(new THREE.MeshStandardMaterial({ color: 0x83868f, roughness: 0.82, metalness: 0.02, map: kit.grime }));
  const stoneDark = bag.add(new THREE.MeshStandardMaterial({ color: 0x43454c, roughness: 0.8, metalness: 0.05, map: kit.grime }));
  const joint = bag.add(new THREE.MeshStandardMaterial({ color: 0x2b2c31, roughness: 1 }));
  const frame = bag.add(new THREE.MeshStandardMaterial({ color: 0x1b1f29, roughness: 0.45, metalness: 0.6 }));
  const brass = bag.add(new THREE.MeshStandardMaterial({ color: 0xc9a45c, metalness: 1, roughness: 0.36, envMapIntensity: 1.2, emissive: 0x3a2608 }));

  return Array.from({ length: n }, () => {
    const group = new THREE.Group();
    group.name = "pillar";
    const put = (to: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const m = new THREE.Mesh(box, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      to.add(m);
      return m;
    };
    const front = 0;
    put(group, stone, 0, TALL / 2, front - DEPTH / 2, W, TALL, DEPTH);
    for (let y = FOOT + JOINT; y < TALL; y += JOINT) put(group, joint, 0, y, front - DEPTH / 2, W + 0.006, 0.014, DEPTH + 0.006);
    put(group, stoneDark, 0, FOOT / 2, front - DEPTH / 2, W + OUT * 2, FOOT, DEPTH + OUT * 2);
    const shadow = makeContactShadow(kit, bag, W * 1.3, 0.9, 0.85);
    shadow.position.set(0, 0.004, 0.12);
    group.add(shadow);

    // 広告。中心を原点に組み、fit で高さに合わせて同じ割合で縮める
    const ad = new THREE.Group();
    group.add(ad);
    put(ad, frame, 0, 0, 0.03, PANEL_W, PANEL_H, 0.08);
    const line = 0.012;
    for (const s of [-1, 1]) {
      put(ad, brass, 0, (s * (PANEL_H - line)) / 2, 0.072, PANEL_W, line, 0.01);
      put(ad, brass, (s * (PANEL_W - line)) / 2, 0, 0.072, line, PANEL_H, 0.01);
    }
    const mat = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x6b1f2a, emissiveIntensity: 0.9, roughness: 0.6 }));
    const back = new THREE.Mesh(plane, mat);
    back.position.z = 0.0715;
    back.scale.set(PW + MAT * 2, PH + MAT * 2, 1);
    ad.add(back);
    const shot = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: HERO_LIGHT, roughness: 0.6 }));
    const pic = new THREE.Mesh(plane, shot);
    pic.position.z = 0.073;
    pic.scale.set(PW, PH, 1);
    pic.visible = false;
    ad.add(pic);
    const glow = makeHalo(kit, bag, 0xffe2b0, 1, 0.13);
    glow.position.z = 0.12;
    glow.scale.set(PANEL_W * 1.6, PANEL_H * 1.35, 1);
    ad.add(glow);

    let color = "-";
    let started = false;
    // 広告が初めて画面に描かれる時（振り向いて見えた時）に、写真を取りに行く。最初の1画面の読み込みには載せない
    back.onBeforeRender = () => {
      const url = started ? "" : SHOP_SHOT_BY_PAINT[color.toLowerCase()];
      if (!url) return;
      started = true;
      void loadShot(url).then((img) => {
        if (!img) return;
        const t = bag.add(new THREE.Texture(img));
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        t.needsUpdate = true;
        shot.emissiveMap = t;
        shot.needsUpdate = true;
        pic.visible = true;
      });
    };
    let tall = 0;
    let lit = -1;
    return {
      group,
      applyColor(c) {
        if (c === color) return;
        color = c;
        setColorSafe(mat.emissive, c, 0x6b1f2a);
      },
      light(k) {
        if (k === lit) return;
        lit = k;
        shot.emissiveIntensity = SIDE_LIGHT + (HERO_LIGHT - SIDE_LIGHT) * k;
      },
      fit(h) {
        if (Math.abs(h - tall) < 1e-3) return;
        tall = h;
        const s = panelScale(h);
        ad.scale.set(s, s, 1);
        ad.position.y = panelMid(h);
      },
    };
  });
}
