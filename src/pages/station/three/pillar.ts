// お店側（形3）の店1軒: 石の柱と、その面の電照の広告。灯りは足さない（灯りの数が替わると全部の描き方が作り直しになる）
import * as THREE from "three";
import { PANEL_H, PANEL_W, PILLAR, panelMid, panelScale } from "../pillarShape";
import { SHOP_SHOT_BY_PAINT, loadShot } from "../shopShots";
import { Bag, makeContactShadow, makeHalo, setColorSafe, type Shared } from "./common";
import { CH, GH, GW, LOOK, type Water } from "../water";

export interface Pillar {
  group: THREE.Group;
  applyColor(c: string): void;
  /** 写真の明るさ。k は主役の割合（1 = 主役）。脇の白い広告が、暗い絵の主役より目立たないようにする */
  light(k: number): void;
  /** 広告の水面（2026-12-26 Hop の決定）。波の無い時は null。power は見せる強さ */
  water(w: Water | null, power: number): void;
  /** 箱の高さ（柱の幅 1.6 に対して） */
  fit(h: number): void;
  /** 写真を先に貼っておく。送っておく模様を返す */
  ahead(): Promise<THREE.Texture[]>;
}

const HERO_LIGHT = 0.86;
const SIDE_LIGHT = 0.15;

/** 写真の描き方に足す、水面: 波の傾きのとおりに絵をずらし、盛り上がりで光を集め、斜めの面に灯りを照り返す */
const WATER_HEAD = `
uniform sampler2D waterMap;
uniform float waterPower;
// 升目の角が見えないよう、なめらかにつないで読む
vec4 waterAt( vec2 uv ) {
  vec2 size = vec2( ${GW}.0, ${GH}.0 );
  vec2 p = uv * size - 0.5;
  vec2 f = fract( p );
  p -= f;
  vec2 w0 = ( 1.0 - f ) * ( 1.0 - f ) * ( 1.0 - f ) / 6.0;
  vec2 w1 = ( 4.0 - 6.0 * f * f + 3.0 * f * f * f ) / 6.0;
  vec2 w2 = ( 1.0 + 3.0 * f + 3.0 * f * f - 3.0 * f * f * f ) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 a = ( p - 0.5 + w1 / g0 ) / size;
  vec2 b = ( p + 1.5 + w3 / g1 ) / size;
  return g0.y * ( g0.x * texture2D( waterMap, a ) + g1.x * texture2D( waterMap, vec2( b.x, a.y ) ) )
       + g1.y * ( g0.x * texture2D( waterMap, vec2( a.x, b.y ) ) + g1.x * texture2D( waterMap, b ) );
}
`;
const WATER_BODY = `
#ifdef USE_EMISSIVEMAP
  if ( waterPower > 0.0 ) {
    // 波の升目は上から数えるので、上下を返して読む
    vec4 wave = waterAt( vec2( vEmissiveMapUv.x, 1.0 - vEmissiveMapUv.y ) ) * waterPower;
    vec2 shift = vec2( wave.x, - wave.y * ${(PILLAR.PW / PILLAR.PH).toFixed(4)} ) * ${LOOK.bend.toFixed(3)};
    // 色ごとに曲がり方が少し違うので、輪のふちに淡い虹がにじむ
    vec3 seen = vec3(
      texture2D( emissiveMap, clamp( vEmissiveMapUv - shift * 0.92, 0.0, 1.0 ) ).r,
      texture2D( emissiveMap, clamp( vEmissiveMapUv - shift, 0.0, 1.0 ) ).g,
      texture2D( emissiveMap, clamp( vEmissiveMapUv - shift * 1.08, 0.0, 1.0 ) ).b );
    totalEmissiveRadiance *= seen * clamp( 1.0 + wave.z * ${LOOK.gather.toFixed(2)}, 0.4, 1.9 );
    vec3 face = normalize( vec3( - wave.x, wave.y, ${(1 / LOOK.slope).toFixed(4)} ) );
    float slant = min( 1.0, dot( wave.xy, wave.xy ) * ${(LOOK.slope * LOOK.slope * 6).toFixed(1)} );
    float shine = pow( max( dot( face, vec3( -0.34, 0.42, 0.84 ) ), 0.0 ), 48.0 ) * slant;
    float rim = pow( max( dot( face, vec3( 0.42, -0.3, 0.857 ) ), 0.0 ), 30.0 ) * slant;
    totalEmissiveRadiance += shine * vec3( 1.5, 1.36, 1.12 ) + rim * vec3( 0.16, 0.24, 0.4 );
  } else {
    totalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv ).rgb;
  }
#endif
`;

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

  // 波は1軒ずつしか出ないので、波の升目は1枚を使い回す
  const half = new Uint16Array(GW * GH * CH);
  const waterMap = bag.add(new THREE.DataTexture(half, GW, GH, THREE.RGBAFormat, THREE.HalfFloatType));
  waterMap.minFilter = waterMap.magFilter = THREE.LinearFilter;
  waterMap.needsUpdate = true;
  let wrote = -1;
  // 写真が届くまでの1点の模様。初めから模様ありの材質にしておくと、写真を貼った時に描き方を作り直さずに済む
  // （作り直しが初めて振り向いた途中に重なって、iPhone で 0.6 秒止まっていた。2027-01-02）
  const blank = bag.add(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
  blank.colorSpace = THREE.SRGBColorSpace;
  blank.needsUpdate = true;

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
    const shot = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: blank, emissiveIntensity: HERO_LIGHT, roughness: 0.6 }));
    const waterPower = { value: 0 };
    shot.onBeforeCompile = (sh) => {
      sh.uniforms.waterMap = { value: waterMap };
      sh.uniforms.waterPower = waterPower;
      sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_pars_fragment>", `#include <emissivemap_pars_fragment>\n${WATER_HEAD}`).replace("#include <emissivemap_fragment>", WATER_BODY);
    };
    shot.customProgramCacheKey = () => "station-water";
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
    let asked: Promise<THREE.Texture | null> | null = null;
    const paste = () => {
      const url = SHOP_SHOT_BY_PAINT[color.toLowerCase()];
      if (!url) return null;
      asked ??= loadShot(url).then((img) => {
        if (!img) return null;
        const t = bag.add(new THREE.Texture(img));
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        t.needsUpdate = true;
        shot.emissiveMap = t;
        pic.visible = true;
        return t;
      });
      return asked;
    };
    // 先に用意する前に振り向いた時は、広告が初めて描かれる時に写真を取りに行く
    back.onBeforeRender = () => {
      if (!asked) void paste();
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
      water(w, power) {
        waterPower.value = w ? power : 0;
        if (!w || !power || w.n === wrote) return;
        wrote = w.n;
        for (let k = 0; k < half.length; k++) half[k] = THREE.DataUtils.toHalfFloat(w.field[k]);
        waterMap.needsUpdate = true;
      },
      async ahead() {
        const t = await paste();
        return t ? [t, waterMap] : [waterMap];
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
