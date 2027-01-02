// ?an=5&omise=1〜3（お店側の試作）の立体。駅の世界（hero.ts）はそのまま借り、お店側のカメラと店6軒の置き場所だけを、
// 文字の層（../miseLayer.tsx）が ../miseLayout.ts の式で決めた箱に合わせて書き直す
import * as THREE from "three";
import { readMise, type MiseLayout } from "../miseLayout";
import { readWater, seenPower } from "../water";
import { HERO } from "./backdrop";
import { Bag, type ElementInstance, type ElementType, type FrameInfo, type Shared } from "./common";
import { createHeroBackType } from "./hero";
import { createPillars, type Pillar } from "./pillar";
import { SHOP_H, SHOP_W } from "./shop";

const sm = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

export function createMiseBackType(shared: Shared): ElementType {
  const back = createHeroBackType(shared);
  /** 形3の柱。駅の世界（店6軒の置き場）ごとに1度だけ作り、振り向くたびに作り直さない */
  let made: { at: THREE.Object3D; bag: Bag; list: Pillar[] } | null = null;
  const pillarsFor = (shops: THREE.Object3D[]) => {
    if (made?.at === shops[0]) return made.list;
    made?.bag.dispose();
    const bag = new Bag();
    const list = createPillars(shared, bag, shops.length);
    list.forEach((p, i) => shops[i].add(p.group));
    made = { at: shops[0], bag, list };
    return list;
  };
  function create(el: HTMLElement): ElementInstance {
    const inner = back.create(el);
    const camera = inner.camera;
    const shops: THREE.Object3D[] = [];
    let gates: THREE.Object3D | null = null;
    let light: THREE.PointLight | null = null;
    for (const o of inner.scene.children) {
      const c = o.children[0];
      if (c?.name === "shop") shops.push(o);
      else if (o instanceof THREE.Group && o.children.some((x) => x instanceof THREE.PointLight)) gates = o;
      else if (o instanceof THREE.PointLight && (o.distance === 14 || o.userData.mise)) light = o;
    }
    if (light) light.userData.mise = true;
    // 形3は、店の絵の代わりに柱を立てる（店の模型は、ほかの形と今のトップのために残す）
    const pillars = el.dataset.omise === "3" && shops.length ? pillarsFor(shops) : null;
    if (pillars) shops.forEach((o) => (o.children[0].visible = false));
    /** 改札を隠す・出す。
     *  形3では、改札と電車側の灯りを場に残し、明るさだけ 0 にする（見た目は丸ごと隠した時と同じ）。
     *  灯りの数が変わると全部の物の描き方が作り直しになり、振り向くたびに2秒ほど止まるため。
     *  電車側の灯りの明るさは、電車側（hero.ts の placeNara）が毎コマ書き直すので、出す時はここでは戻さない */
    const showGates = (on: boolean, omise: number) => {
      if (omise !== 3) {
        if (gates) gates.visible = on;
        return;
      }
      for (const g of inner.scene.children) {
        const rig = g.name === "nara-rig";
        if (!rig && g.name !== "kaisatsu") continue;
        for (const o of g.children) {
          if (o instanceof THREE.Light) {
            if (!rig) o.userData.full ??= o.intensity;
            if (!on) o.intensity = 0;
            else if (!rig) o.intensity = o.userData.full;
          } else {
            o.userData.shown ??= o.visible;
            o.visible = on && o.userData.shown;
          }
        }
      }
    };
    let form = 0;
    const pos = new THREE.Vector3();
    const pro = new THREE.Matrix4();
    /** 箱のとおりに、足元の高さから奥行きを、奥行きから大きさを決める。画面の左は +x */
    const place = (L: MiseLayout, zc: number) => {
      const F = L.W * 1.35;
      // 一番奥の店が、2階建ての壁のすぐ手前に来る目の高さ
      const eye = ((HERO.SHOP_Z - 1.2 - zc) * (L.farFeet - L.yh)) / F;
      const camX = -L.walk * 1.5;
      L.items.forEach((q, i) => {
        const o = shops[i];
        if (!o) return;
        const D = (F * eye) / Math.max(4, q.feet - L.yh);
        const sx = ((q.w / F) * D) / SHOP_W;
        o.position.set(camX - ((q.cx - L.W / 2) / F) * D, HERO.DECK_Y, zc + D);
        o.scale.set(sx, ((q.h / F) * D) / SHOP_H, sx);
        if (pillars) {
          // 柱と広告は縦横同じ割合で縮める（箱の縦横比では伸ばさない）
          pillars[i].group.scale.y = sx / o.scale.y;
          pillars[i].fit((q.h / q.w) * SHOP_W);
          pillars[i].light(q.k);
        }
        // 形3 は主役が真ん中に来るので、正面から当てると窓の絵が照り返しで飛ぶ。灯りを店の屋根より上へ上げ、照り返しを窓の外へ逃がす
        if (light && q.k > 0.5) light.position.set(o.position.x * 0.9 + camX * 0.1, HERO.DECK_Y + (L.omise === 3 ? SHOP_H * o.scale.y * 1.5 : eye * 0.9), zc + D * 0.45);
      });
      if (light) {
        // 奥から3段に並ぶ形（omise=1）は床が広く見えるので、明かりを広げる
        light.intensity = L.omise === 1 ? 40 : 14;
        light.distance = L.omise === 1 ? 30 : 14;
      }
      form = L.omise;
      showGates(false, form);
      pos.set(camX, HERO.DECK_Y + eye, zc);
      const n = 0.1;
      pro.makePerspective((-L.W / 2 / F) * n, (L.W / 2 / F) * n, (L.yh / F) * n, (-(L.H - L.yh) / F) * n, n, 400);
    };
    const paint = () => {
      if (pillars) (el.dataset.shopColors ?? "").split(",").forEach((x, i) => pillars[i]?.applyColor(x.trim()));
    };
    return {
      ...inner,
      async ahead() {
        paint();
        const sent = await Promise.all((pillars ?? []).map((p) => p.ahead()));
        return { objects: (pillars ?? []).map((p) => p.group), textures: sent.flat() };
      },
      update(f: FrameInfo) {
        paint();
        const w = readWater(el);
        const L = readMise(el);
        pillars?.forEach((p, i) => p.water(w && w.i === i ? w : null, w && L ? seenPower(w, L.f) : 0));
        if (!L) return inner.update(f);
        // お店側の決まったカメラの奥行きだけ借りる（時計は進めない）
        inner.update({ ...f, dt: 0, turn: null });
        const zc = camera.position.z;
        inner.update(f);
        place(L, zc);
        // 振り向きの後半で、駅の決まったカメラからこの形のカメラへ続けてつなぐ
        const yaw = f.turn ? Math.atan2(Math.sin(f.turn.yaw), Math.cos(f.turn.yaw)) : Math.PI;
        const q = f.turn ? sm((Math.abs(yaw) / Math.PI - 0.5) / 0.5) : 1;
        if (f.turn) showGates(q < 0.5, form);
        camera.position.lerp(pos, q);
        if (!f.turn) camera.rotation.set(0, Math.PI, 0, "YXZ");
        camera.updateMatrixWorld();
        const a = camera.projectionMatrix.elements;
        const b = pro.elements;
        for (let i = 0; i < 16; i++) a[i] += (b[i] - a[i]) * q;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      },
      dispose() {
        showGates(true, form);
        if (light) {
          light.intensity = 14;
          light.distance = 14;
        }
        inner.dispose();
      },
    };
  }
  return {
    create,
    dispose: () => {
      made?.bag.dispose();
      made = null;
      back.dispose();
    },
  };
}
