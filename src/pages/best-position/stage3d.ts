// 会場の絵を描く係(Three.js)。寸法は sim/ の計算と同じ値を使い、絵と計算がずれないようにする。
import * as THREE from "three";
import { HEAD_R, MEMBERS, MEMBER_HEIGHT, SHOULDER_DROP, TORSO_B, memberPos } from "./sim/model";
import { PHONE_H, PHONE_W, bodyOfPerson } from "./sim/body";
import { OneBody, buildCrowd, hideInCrowd } from "./crowdMesh";
import type { Crowd } from "./crowdMesh";
import type { Person, Placed, Venue } from "./sim/model";
import { ASPECT, TAN_V } from "./sim/view";
import type { CamPose, Occ } from "./sim/view";

/** 人形の衣装の色(架空。実在の配色表は使わない) */
export const MEMBER_COLORS = ["#d93a3a", "#2f6fd6", "#e3b90f", "#2fa35a", "#8a55c8", "#f08a24"];
export const MEMBER_COLOR_NAMES = ["赤", "青", "黄", "緑", "紫", "オレンジ"];

export interface Fx { focusNear: number; grain: number }
export interface Rect { x: number; y: number; w: number; h: number }

const SKIN = 0xe6c9ad;
const NEAR_SPLIT = 2.4;
/** スマホの6面。客席の後ろ側(＋z)を向く面だけ光る画面、ほかは黒い本体 */
function phoneMats(): THREE.Material[] {
  const dark = new THREE.MeshLambertMaterial({ color: 0x15161a });
  return [dark, dark, dark, dark, new THREE.MeshBasicMaterial({ color: 0xdfeeff }), dark];
}

// 低い解像度で描いた絵を画面へ写す時の色づけ(荒れの粒を足す)
const BLIT_VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const BLIT_FRAG = `
uniform sampler2D tex; uniform float grain; uniform float seed; varying vec2 vUv;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
void main(){
  vec4 c = texture2D(tex, vUv);
  float n = (rnd(floor(vUv * vec2(180.0, 320.0))) - 0.5) * grain * 0.28;
  gl_FragColor = vec4(c.rgb + n, 1.0);
}`;

export class StageView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, ASPECT, 0.05, 90);
  private blitScene = new THREE.Scene();
  private blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private blitMat: THREE.ShaderMaterial;
  private targets = new Map<string, THREE.WebGLRenderTarget>();
  private venue: Venue | null = null;
  private placed: Placed[] = [];
  private crowd: Crowd | null = null;
  private screens: THREE.InstancedMesh | null = null;
  private dolls: { root: THREE.Group; armL: THREE.Mesh; armR: THREE.Mesh }[] = [];
  private me: { root: THREE.Group; bodies: OneBody[]; screen: THREE.Mesh } | null = null;
  private movers = new Map<number, OneBody>();
  private marker: THREE.Group | null = null;
  private world = new THREE.Group();
  private dummy = new THREE.Object3D();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private oshi = 0;
  lost = false;

  constructor(canvas: HTMLCanvasElement) {
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.autoClear = false;
    this.scene.add(this.world);
    this.blitMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null }, grain: { value: 0 }, seed: { value: 0 } },
      vertexShader: BLIT_VERT, fragmentShader: BLIT_FRAG, depthTest: false, depthWrite: false,
    });
    this.blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMat));
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; });
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
  }

  /** 会場・観客・人形を組み立てる */
  setScene(venue: Venue, placed: Placed[], oshi: number) {
    this.clearWorld();
    this.venue = venue;
    this.placed = placed;
    this.oshi = oshi;
    const w = this.world;
    const mall = venue.kind === "mall";
    this.scene.background = new THREE.Color(mall ? 0xdfe3e8 : 0x101216);
    // 明るさは Three.js の物理の単位(面の明るさ = 光 ÷ π)に合わせて π 倍しておく
    w.add(new THREE.HemisphereLight(0xffffff, mall ? 0x8a8d93 : 0x30323a, (mall ? 0.95 : 0.6) * Math.PI));
    const sun = new THREE.DirectionalLight(0xffffff, (mall ? 0.35 : 0.5) * Math.PI);
    sun.position.set(2, 8, 6);
    w.add(sun);
    const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), lam(c));
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      w.add(m);
      return m;
    };
    // 床
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), lam(mall ? 0xc9ccd1 : 0x26282d));
    floor.rotation.x = -Math.PI / 2;
    w.add(floor);
    // 女性限定エリア(床の色を少し変える。場所は【仮】)
    {
      const fs = venue.spots.filter((s) => s.zone === "floor" && s.women);
      if (fs.length) {
        const hp = venue.pitch / 2;
        const x0 = Math.min(...fs.map((s) => s.x)) - hp, x1 = Math.max(...fs.map((s) => s.x)) + hp;
        const z0 = Math.min(...fs.map((s) => s.z)) - hp, z1 = Math.max(...fs.map((s) => s.z)) + hp;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), lam(mall ? 0xe6bfd0 : 0x45343f));
        m.rotation.x = -Math.PI / 2;
        m.position.set((x0 + x1) / 2, 0.004, (z0 + z1) / 2);
        w.add(m);
      }
    }
    // ステージと機材
    for (const b of venue.boxes) {
      const c = b.kind === "stage" ? (mall ? 0x3b3f47 : 0x1b1c20) : b.kind === "speaker" ? 0x111214 : 0xf2f2ee;
      box(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, c);
    }
    // ステージの後ろの幕と柱
    box(-venue.stageHalfW - 0.3, venue.stageHalfW + 0.3, 0, venue.stageH + 3.2, -venue.stageDepth - 0.25, -venue.stageDepth - 0.05, mall ? 0x20304f : 0x15161a);
    for (const sx of [-1, 1]) box(sx * (venue.stageHalfW + 0.2) - 0.08, sx * (venue.stageHalfW + 0.2) + 0.08, 0, venue.stageH + 3.4, -venue.stageDepth, -venue.stageDepth + 0.16, 0x8d9299);
    box(-venue.stageHalfW - 0.3, venue.stageHalfW + 0.3, venue.stageH + 3.2, venue.stageH + 3.4, -venue.stageDepth, -venue.stageDepth + 0.16, 0x8d9299);
    // 最前の柵
    box(-venue.areaHalfW - 0.3, venue.areaHalfW + 0.3, 0, 0.9, 0.5, 0.55, 0x8d9299);
    if (mall) {
      // 吹き抜けのまわり(店の壁)と上の階
      box(-16, -13, 0, 9, -8, 18, 0xeceae4);
      box(13, 16, 0, 9, -8, 18, 0xeceae4);
      box(-16, 16, 0, 9, -10, -8, 0xe4e2dc);
      box(-13, 13, venue.upperY - 0.35, venue.upperY, 11, 18, 0xd4d2cc);
      const glass = box(-13, 13, venue.upperY, venue.upperY + 1.1, 10.98, 11.03, 0xaab4bd);
      glass.material.transparent = true;
      glass.material.opacity = 0.35;
      box(-13, 13, venue.upperY + 1.08, venue.upperY + 1.13, 10.96, 11.05, 0x70767d);
      box(-13, 13, 0, 9, 18, 18.3, 0xe4e2dc);
      // 店の並び(壁の帯と看板の色面。文字は入れない)
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 6; k++) box(sx * 12.98 - 0.03, sx * 12.98 + 0.03, 0.2, 3.2, -7 + k * 4, -4 + k * 4, [0xd8c9b0, 0xb9c7cf, 0xcdb9b9, 0xbfcbb5][k % 4]);
        box(sx * 12.9 - 0.2, sx * 12.9 + 0.2, venue.upperY - 0.35, venue.upperY, -8, 18, 0xc9c7c1);
        box(sx * 12.9 - 0.2, sx * 12.9 + 0.2, venue.upperY * 2 - 0.35, venue.upperY * 2, -8, 18, 0xc9c7c1);
      }
      box(-13, 13, venue.upperY - 0.35, venue.upperY, -8.2, -7.9, 0xc9c7c1);
      box(-13, 13, venue.upperY * 2 - 0.35, venue.upperY * 2, -8.2, -7.9, 0xc9c7c1);
    } else {
      box(-7.2, -6.9, 0, 5, -5, 10, 0x17181c);
      box(6.9, 7.2, 0, 5, -5, 10, 0x17181c);
      // 後ろの壁。まん中に入口の扉の穴を空ける
      box(-7.2, venue.gateX - 0.6, 0, 5, 9.6, 9.9, 0x17181c);
      box(venue.gateX + 0.6, 7.2, 0, 5, 9.6, 9.9, 0x17181c);
      box(venue.gateX - 0.6, venue.gateX + 0.6, 2.2, 5, 9.6, 9.9, 0x17181c);
      box(venue.gateX - 0.66, venue.gateX - 0.6, 0, 2.2, 9.55, 9.95, 0x5a5d63);
      box(venue.gateX + 0.6, venue.gateX + 0.66, 0, 2.2, 9.55, 9.95, 0x5a5d63);
      box(-7.2, 7.2, 4.8, 5, -5, 10, 0x0e0f12);
      // ステージの上の照明
      for (let i = 0; i < 6; i++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: [0xffe9b0, 0xb0d8ff, 0xffc0d0][i % 3] }));
        l.position.set(-3.5 + i * 1.4, venue.stageH + 3.1, -0.4);
        w.add(l);
      }
      const spot = new THREE.PointLight(0xffffff, 60, 14);
      spot.position.set(0, venue.stageH + 3, -0.5);
      w.add(spot);
    }
    if (mall) {
      // 優先エリアを囲む縄。後ろの辺のまん中が入口の切れ目で、そこから後ろへ列の縄が伸びる【仮】
      const postGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.95, 10), postMat = lam(0x8d9299), ropeMat = lam(0xb03a48);
      const post = (x: number, z: number) => { const m = new THREE.Mesh(postGeo, postMat); m.position.set(x, 0.475, z); w.add(m); };
      const rope = (x0: number, z0: number, x1: number, z1: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, z1 - z0), 0.04, 0.04), ropeMat);
        m.position.set((x0 + x1) / 2, 0.86, (z0 + z1) / 2);
        m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        w.add(m);
      };
      const xw = venue.areaHalfW + 0.3, zb = venue.gateZ, gx = venue.gateX;
      for (const [a, b] of [[-xw, gx - 0.6], [gx + 0.6, xw]]) {
        for (let k = 0; k <= 4; k++) post(a + ((b - a) * k) / 4, zb);
        rope(a, zb, b, zb);
      }
      for (const sx of [-1, 1]) {
        for (let k = 0; k <= 6; k++) post(sx * xw, 0.6 + ((zb - 0.6) * k) / 6);
        rope(sx * xw, 0.6, sx * xw, zb);
        for (let k = 0; k <= 4; k++) post(gx + sx * 0.6, zb + k * 1.4);
        rope(gx + sx * 0.6, zb, gx + sx * 0.6, zb + 5.6);
      }
    }
    // 床の押した所の印(入場で歩く時だけ出す)
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const marker = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.21, 32), ringMat);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), ringMat.clone());
    for (const m of [ring, dot]) { m.rotation.x = -Math.PI / 2; marker.add(m); }
    dot.position.y = 0.001;
    marker.visible = false;
    w.add(marker);
    this.marker = marker;
    // 人形
    this.dolls = [];
    for (let m = 0; m < MEMBERS; m++) {
      const H = MEMBER_HEIGHT[m];
      const sh = H - SHOULDER_DROP;
      const root = new THREE.Group();
      const cyl = (y0: number, y1: number, c: number) => {
        const g = new THREE.CylinderGeometry(1, 1, y1 - y0, 14);
        const me = new THREE.Mesh(g, lam(c));
        me.scale.set(0.19, 1, TORSO_B);
        me.position.y = (y0 + y1) / 2;
        root.add(me);
      };
      cyl(0, H * 0.5, 0xf4f4f2);
      cyl(H * 0.5, sh, new THREE.Color(MEMBER_COLORS[m]).getHex());
      const head = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 14, 10), lam(SKIN));
      head.position.y = H - HEAD_R;
      root.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R * 1.04, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), lam(0x2a1d14));
      hair.position.y = H - HEAD_R;
      hair.position.z = -0.012;
      root.add(hair);
      const arm = (sx: number) => {
        const g = new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8);
        g.translate(0, 0.25, 0);
        const a = new THREE.Mesh(g, lam(new THREE.Color(MEMBER_COLORS[m]).getHex()));
        a.position.set(sx * 0.2, sh - 0.04, 0);
        root.add(a);
        return a;
      };
      const armL = arm(-1), armR = arm(1);
      w.add(root);
      this.dolls.push({ root, armL, armR });
    }
    this.setCrowd(placed);
    // 自分の体(真後ろの人の画面にだけ出す)
    const meRoot = new THREE.Group();
    const meBodies = [new OneBody("female"), new OneBody("male")];
    const meScreen = new THREE.Mesh(new THREE.BoxGeometry(PHONE_W, PHONE_H, 0.012), phoneMats());
    meRoot.add(meBodies[0].mesh, meBodies[1].mesh, meScreen);
    meRoot.visible = false;
    w.add(meRoot);
    this.me = { root: meRoot, bodies: meBodies, screen: meScreen };
  }

  /** 立ち止まっている観客を組み直す(入場で人が場所に着いた時) */
  setCrowd(placed: Placed[]) {
    const w = this.world;
    for (const o of [this.crowd?.mesh, this.screens]) {
      if (!o) continue;
      w.remove(o);
      o.geometry.dispose();
      for (const x of Array.isArray(o.material) ? o.material : [o.material]) x.dispose();
    }
    this.placed = placed;
    this.hiddenSpot = -1;
    // 観客(配布されている人型の素材。全員ぶんを1つの形にまとめて描く)
    this.crowd = buildCrowd(placed);
    w.add(this.crowd.mesh);
    // スマホ(後ろの人から見える面が光る画面)
    this.screens = new THREE.InstancedMesh(new THREE.BoxGeometry(PHONE_W, PHONE_H, 0.012), phoneMats(), Math.max(1, placed.length));
    this.screens.frustumCulled = false;
    this.screens.count = placed.length;
    for (let i = 0; i < placed.length; i++) this.placePhone(i, true);
    w.add(this.screens);
  }

  /** 歩いている人・並んでいる人(1人ずつ動かす)。key が同じなら同じ人 */
  setMovers(list: { key: number; person: Person; x: number; y0: number; z: number }[]) {
    const seen = new Set<number>();
    for (const m of list) {
      seen.add(m.key);
      const body = bodyOfPerson(m.person);
      let ob = this.movers.get(m.key);
      if (!ob) { ob = new OneBody(body.model, true); this.movers.set(m.key, ob); this.world.add(ob.mesh); }
      ob.update(body, m.x, m.y0, m.z);
    }
    for (const [k, ob] of this.movers) {
      if (seen.has(k)) continue;
      this.world.remove(ob.mesh);
      ob.mesh.geometry.dispose();
      (ob.mesh.material as THREE.Material).dispose();
      this.movers.delete(k);
    }
  }

  /** 床の押した所の印。null で消す */
  setMarker(p: { x: number; y: number; z: number } | null) {
    if (!this.marker) return;
    this.marker.visible = !!p;
    if (p) this.marker.position.set(p.x, p.y + 0.012, p.z);
  }

  private placePhone(i: number, show: boolean) {
    const p = this.placed[i];
    const ph = show ? bodyOfPerson(p).phone : null;
    if (!ph) this.screens!.setMatrixAt(i, this.zero);
    else {
      const d = this.dummy;
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.position.set(p.x + ph.x, p.floorY + ph.y - PHONE_H / 2, p.z + ph.z);
      d.updateMatrix();
      this.screens!.setMatrixAt(i, d.matrix);
    }
    this.screens!.instanceMatrix.needsUpdate = true;
  }

  private update(t: number, me: Occ | null, hideSpotId: number) {
    const venue = this.venue!;
    for (let m = 0; m < MEMBERS; m++) {
      const q = memberPos(m, t);
      const d = this.dolls[m];
      d.root.position.set(q.x, venue.stageH, q.z);
      const sw = 0.5 + 0.9 * Math.abs(Math.sin(t * 2.1 + m));
      d.armL.rotation.z = Math.PI - sw;
      d.armR.rotation.z = -(Math.PI - sw);
    }
    if (hideSpotId !== this.hiddenSpot) {
      for (let i = 0; i < this.placed.length; i++) {
        const sp = this.placed[i].spotId;
        if (sp === hideSpotId) this.placePhone(i, false);
        else if (sp === this.hiddenSpot) this.placePhone(i, true);
      }
      hideInCrowd(this.crowd!, hideSpotId);
      this.hiddenSpot = hideSpotId;
    }
    const a = this.me!;
    a.root.visible = !!me;
    if (me) {
      const b = me.body ?? null;
      for (const ob of a.bodies) ob.update(b, me.x, me.y0, me.z);
      a.screen.visible = !!(b && b.phone);
      if (b && b.phone) a.screen.position.set(me.x + b.phone.x, me.y0 + b.phone.y - PHONE_H / 2, me.z + b.phone.z);
    }
  }
  private hiddenSpot = -1;

  private setCamera(pose: CamPose, near: number, far: number) {
    const c = this.camera;
    c.fov = (2 * Math.atan(TAN_V / pose.zoom) * 180) / Math.PI;
    c.aspect = ASPECT;
    c.near = near;
    c.far = far;
    c.position.set(pose.x, pose.y, pose.z);
    c.rotation.order = "YXZ";
    c.rotation.set(pose.pitch, -pose.yaw, 0);
    c.updateProjectionMatrix();
  }

  private target(w: number, h: number, linear: boolean): THREE.WebGLRenderTarget {
    const key = `${w}x${h}${linear ? "l" : "n"}`;
    let rt = this.targets.get(key);
    if (!rt) {
      if (this.targets.size > 8) { for (const t of this.targets.values()) t.dispose(); this.targets.clear(); }
      rt = new THREE.WebGLRenderTarget(w, h, { minFilter: linear ? THREE.LinearFilter : THREE.NearestFilter, magFilter: linear ? THREE.LinearFilter : THREE.NearestFilter, depthBuffer: true });
      this.targets.set(key, rt);
    }
    return rt;
  }

  /**
   * 1枚描く。rect は画面の中の描く場所(CSS の画素。左上が原点)。
   * me を渡すと自分の体も描く(真後ろの人の画面用)。hideSpotId の場所の観客は描かない。
   */
  render(t: number, pose: CamPose, fx: Fx, rect: Rect, me: Occ | null = null, hideSpotId = -1) {
    if (!this.venue || this.lost) return;
    const r = this.renderer;
    this.update(t, me, hideSpotId);
    const size = r.getSize(new THREE.Vector2());
    const vy = size.y - rect.y - rect.h;
    const toScreen = () => {
      r.setRenderTarget(null);
      r.setViewport(rect.x, vy, rect.w, rect.h);
      r.setScissor(rect.x, vy, rect.w, rect.h);
      r.setScissorTest(true);
    };
    const blur = fx.focusNear > 0.5;
    if (!blur && fx.grain <= 0.01) {
      toScreen();
      this.setCamera(pose, 0.05, 90);
      r.clear();
      r.render(this.scene, this.camera);
      return;
    }
    // 荒れ: 低い解像度で描いてから引き伸ばす。ピンぼけ: 奥だけ低い解像度で描いてぼかし、手前はくっきり重ねる
    const pr = r.getPixelRatio();
    const q = blur ? 0.11 : 1 / (1 + fx.grain * 4.5);
    const tw = Math.max(24, Math.round(rect.w * pr * q)), th = Math.max(42, Math.round(rect.h * pr * q));
    const rt = this.target(tw, th, blur);
    r.setRenderTarget(rt);
    r.setScissorTest(false);
    r.setViewport(0, 0, tw, th);
    this.setCamera(pose, blur ? NEAR_SPLIT : 0.05, 90);
    r.clear();
    r.render(this.scene, this.camera);
    toScreen();
    this.blitMat.uniforms.tex.value = rt.texture;
    this.blitMat.uniforms.grain.value = fx.grain;
    this.blitMat.uniforms.seed.value = Math.floor(t * 20) * 0.37;
    r.clear();
    r.render(this.blitScene, this.blitCam);
    if (blur) {
      this.setCamera(pose, 0.05, NEAR_SPLIT);
      r.clearDepth();
      const bg = this.scene.background;
      this.scene.background = null;
      r.render(this.scene, this.camera);
      this.scene.background = bg;
    }
  }

  /** 画面全体を塗りつぶす(分割して描く前に) */
  clearAll(color = 0x000000) {
    const r = this.renderer;
    r.setRenderTarget(null);
    r.setScissorTest(false);
    r.setClearColor(color, 1);
    r.clear();
  }

  /**
   * 確認用。観客・推し・ほかの人形・機材を決まった色で塗って描き、画面に占める割合を数える。
   * 絵と計算がずれていないかを機械で突き合わせるために使う(遊ぶ人には見せない)。
   */
  probe(t: number, pose: CamPose, me: Occ | null = null, hideSpotId = -1) {
    if (!this.venue) return null;
    const r = this.renderer;
    this.update(t, me, hideSpotId);
    const W = 180, H = 320;
    const rt = this.target(W, H, false);
    const swaps: [THREE.Mesh, THREE.Material | THREE.Material[], THREE.InstancedBufferAttribute | null][] = [];
    const flat = (c: number) => new THREE.MeshBasicMaterial({ color: c });
    const paint = (o: THREE.Object3D, c: number) => o.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!m.isMesh) return;
      const im = m as THREE.InstancedMesh;
      swaps.push([m, m.material, im.isInstancedMesh ? im.instanceColor : null]);
      if (im.isInstancedMesh) im.instanceColor = null;
      m.material = flat(c);
    });
    paint(this.world, 0x000000);
    // 観客: 体=赤、上げている腕とスマホ=赤紫(頂点ごとの確認用の色に差し替えて描く)
    const cg = this.crowd!.mesh.geometry;
    cg.setAttribute("color", this.crowd!.probeColor);
    this.crowd!.mesh.material = [new THREE.MeshBasicMaterial({ vertexColors: true })];
    this.screens!.material = flat(0xff00ff);
    this.dolls.forEach((d, m) => d.root.traverse((x) => { if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).material = flat(m === this.oshi ? 0x00ff00 : 0x0000ff); }));
    if (this.me) this.me.root.traverse((x) => { if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).material = flat(0x00ffff); });
    const bg = this.scene.background;
    this.scene.background = new THREE.Color(0x000000);
    r.setRenderTarget(rt);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    this.setCamera(pose, 0.05, 90);
    r.clear();
    r.render(this.scene, this.camera);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    r.setRenderTarget(null);
    this.scene.background = bg;
    for (const [m, mat, ic] of swaps) { m.material = mat; if (ic) (m as THREE.InstancedMesh).instanceColor = ic; }
    cg.setAttribute("color", this.crowd!.color);
    const out = { crowd: 0, crowdLower: 0, arms: 0, oshi: 0, others: 0, me: 0, oshiTopRow: -1, oshiBottomRow: -1, crowdTopRow: -1 };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, R = px[i] > 127, G = px[i + 1] > 127, B = px[i + 2] > 127;
      if (R && !G) { if (B) out.arms++; else out.crowd++; if (y < H / 2) out.crowdLower++; if (!B && y > out.crowdTopRow) out.crowdTopRow = y; }
      else if (G && !R && !B) { out.oshi++; if (out.oshiBottomRow < 0) out.oshiBottomRow = y; out.oshiTopRow = y; }
      else if (B && !R && !G) out.others++;
      else if (G && B && !R) out.me++;
    }
    const all = W * H;
    return {
      /** 観客(頭・体・腕)が画面に占める割合 */
      crowdAll: (out.crowd + out.arms) / all,
      /** 画面の下半分のうち観客で埋まっている割合 */
      crowdLowerHalf: out.crowdLower / (all / 2),
      arms: out.arms / all,
      oshi: out.oshi / all,
      others: out.others / all,
      me: out.me / all,
      /** 推しが映っている縦の範囲(0=画面の下、1=上) */
      oshiBottom: out.oshiBottomRow / H, oshiTop: out.oshiTopRow / H,
      crowdTop: out.crowdTopRow / H,
    };
  }

  /**
   * 確認用。観客(と、渡されていれば自分の体)だけを描いて、画素ごとに「人がいるか」を返す(1=いる)。
   * 計算側の当たりの形と、絵の形がずれていないかを突き合わせるために使う。行は画面の下から上の順。
   */
  crowdMask(t: number, pose: CamPose, me: Occ | null = null, hideSpotId = -1, W = 180, H = 320): Uint8Array {
    const r = this.renderer;
    this.update(t, me, hideSpotId);
    const rt = this.target(W, H, false);
    const keep = new Set<THREE.Object3D>([this.crowd!.mesh, this.screens!, this.me!.root]);
    const hidden: THREE.Object3D[] = [];
    for (const o of this.world.children) if (!keep.has(o) && o.visible) { o.visible = false; hidden.push(o); }
    const cg = this.crowd!.mesh.geometry, cm = this.crowd!.mesh.material;
    cg.setAttribute("color", this.crowd!.probeColor);
    this.crowd!.mesh.material = [new THREE.MeshBasicMaterial({ vertexColors: true })];
    const sm = this.screens!.material;
    this.screens!.material = new THREE.MeshBasicMaterial({ color: 0xff00ff });
    const meMats: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    this.me!.root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { meMats.push([m, m.material]); m.material = new THREE.MeshBasicMaterial({ color: 0xff0000 }); } });
    const bg = this.scene.background;
    this.scene.background = new THREE.Color(0x000000);
    r.setRenderTarget(rt);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    this.setCamera(pose, 0.05, 90);
    r.clear();
    r.render(this.scene, this.camera);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    r.setRenderTarget(null);
    this.scene.background = bg;
    for (const o of hidden) o.visible = true;
    cg.setAttribute("color", this.crowd!.color);
    this.crowd!.mesh.material = cm;
    this.screens!.material = sm;
    for (const [m, mat] of meMats) m.material = mat;
    const out = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) out[i] = px[i * 4] > 127 ? 1 : 0;
    return out;
  }

  /** 確認用。観客の体の三角の数 */
  get crowdTriangles(): number { return this.crowd ? this.crowd.triangles : 0; }

  private clearWorld() {
    this.world.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const x of mats) x.dispose();
      }
    });
    this.world.clear();
    this.movers.clear();
    this.marker = null;
    this.crowd = null;
    this.screens = null;
    this.hiddenSpot = -1;
  }

  dispose() {
    this.clearWorld();
    for (const t of this.targets.values()) t.dispose();
    this.targets.clear();
    this.blitMat.dispose();
    this.renderer.dispose();
    // 画面から外れた後は、絵の土台(WebGL)をブラウザに返す。やり直しを重ねても溜まらないように
    const r = this.renderer, cv = r.domElement;
    setTimeout(() => { if (!cv.isConnected) r.forceContextLoss(); }, 0);
  }
}
