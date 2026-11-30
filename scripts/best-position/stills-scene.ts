// 手元の確認用(製品には入らない)。入場を「自分の目線で並ぶ→歩く→決める」に作り直す前の止め絵を、本物の描く係で写す。
// 入口の縄・入口・床の押した印・画面の案内は、この止め絵の中だけの見本。
// stills.mjs から、手元の画面の係(5199)を通して読み込む。
import * as THREE from "three";
import { buildVenue } from "../../src/pages/best-position/sim/model";
import type { Placed } from "../../src/pages/best-position/sim/model";
import { genCrowd, simulateEntry } from "../../src/pages/best-position/sim/crowd";
import { standable } from "../../src/pages/best-position/sim/analyze";
import { StageView } from "../../src/pages/best-position/stage3d";
import { ASPECT, TAN_V } from "../../src/pages/best-position/sim/view";
import type { CamPose } from "../../src/pages/best-position/sim/view";

const W = 390, H = 844;
export const COND = { seed: 123456, no: 200, h: 1.5, oshi: 4 };
/** 入口(見本・【仮】): 優先エリアの後ろのまん中。縄で囲った後ろの辺の切れ目から入る */
export const GATE = { x: 0, z: 9.3, halfW: 0.6 };

/** スマホを下ろした姿にする(並んでいる時・歩いている時は撮っていない) */
const down = (p: Placed): Placed => ({ ...p, vertical: false, films: false, armOff: -9 });

function venueAndEntry() {
  const venue = buildVenue("mall");
  const crowd = genCrowd(COND.seed, venue);
  const pre = simulateEntry(venue, crowd, COND.no, -1);
  return { venue, crowd, pre };
}

/** 自分の番に空いている場所のうち、入口から空いている場所だけを通って行ける物の割合 */
export function reach() {
  const { venue, pre } = venueAndEntry();
  const free = new Set(standable(venue, pre.freeAtTurn, false).filter((s) => s.zone === "floor").map((s) => s.id));
  const floor = venue.spots.filter((s) => s.zone === "floor");
  const at = new Map(floor.map((s) => [`${s.row},${s.col}`, s]));
  // 入口に近い最後列の空きから始める
  const seen = new Set<number>();
  const q = floor.filter((s) => s.row === venue.rows - 1 && free.has(s.id));
  q.forEach((s) => seen.add(s.id));
  while (q.length) {
    const s = q.shift()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [-1, s.row % 2 ? 1 : -1], [1, s.row % 2 ? 1 : -1]]) {
      const n = at.get(`${s.row + dr},${s.col + dc}`);
      if (n && free.has(n.id) && !seen.has(n.id)) { seen.add(n.id); q.push(n); }
    }
  }
  const rows = [...free].map((id) => venue.spots[id].row);
  return { free: free.size, reachable: seen.size, frontFreeRow: Math.min(...rows), placedOnFloor: pre.placed.filter((p) => venue.spots[p.spotId].zone === "floor").length };
}

function addMock(view: StageView, venue: ReturnType<typeof buildVenue>) {
  const world = (view as unknown as { world: THREE.Group }).world;
  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const post = (x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.95, 10), lam(0x8d9299));
    m.position.set(x, 0.475, z);
    world.add(m);
  };
  const rope = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.04), lam(0xb03a48));
    m.position.set((x0 + x1) / 2, 0.86, (z0 + z1) / 2);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    world.add(m);
  };
  const xw = venue.areaHalfW + 0.3, zb = GATE.z;
  // 後ろの辺(まん中だけ切れ目)と、両横の辺
  for (const [a, b] of [[-xw, -GATE.halfW], [GATE.halfW, xw]]) {
    for (let x = a; x <= b + 1e-6; x += (b - a) / 4) post(x, zb);
    rope(a, zb, b, zb);
  }
  for (const sx of [-1, 1]) {
    for (let z = 0.6; z <= zb; z += (zb - 0.6) / 6) post(sx * xw, z);
    rope(sx * xw, 0.6, sx * xw, zb);
  }
  // 入口から後ろへ伸びる列の両側の縄
  for (const sx of [-1, 1]) {
    for (let z = zb; z <= zb + 4.2; z += 1.4) post(sx * GATE.halfW, z);
    rope(sx * GATE.halfW, zb, sx * GATE.halfW, zb + 4.2);
  }
  return world;
}

function floorRing(world: THREE.Group, x: number, z: number) {
  const g = new THREE.RingGeometry(0.14, 0.21, 32);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.012, z);
  world.add(m);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(x, 0.013, z);
  world.add(dot);
}

/** 画面の点(CSS画素)に写る床の位置。床に当たらなければ null */
function floorAt(pose: CamPose, px: number, py: number) {
  const nx = (px / W) * 2 - 1, ny = 1 - (py / H) * 2;
  const tv = TAN_V / pose.zoom, th = tv * ASPECT;
  const cam = new THREE.PerspectiveCamera((2 * Math.atan(tv) * 180) / Math.PI, ASPECT, 0.05, 90);
  cam.position.set(pose.x, pose.y, pose.z);
  cam.rotation.order = "YXZ";
  cam.rotation.set(pose.pitch, -pose.yaw, 0);
  cam.updateMatrixWorld();
  const d = new THREE.Vector3(nx * th, ny * tv, -1).applyQuaternion(cam.quaternion);
  if (d.y >= -1e-6) return null;
  const k = -pose.y / d.y;
  return { x: pose.x + d.x * k, z: pose.z + d.z * k };
}

function stage(): { canvas: HTMLCanvasElement; ui: HTMLDivElement } {
  document.body.innerHTML = "";
  document.body.style.margin = "0";
  document.documentElement.style.overflow = "hidden";
  const box = document.createElement("div");
  box.id = "still";
  box.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#000;font-family:system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif`;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = `position:absolute;inset:0;width:${W}px;height:${H}px`;
  const ui = document.createElement("div");
  ui.style.cssText = "position:absolute;inset:0;pointer-events:none";
  box.append(canvas, ui);
  document.body.append(box);
  return { canvas, ui };
}

const pill = "background:rgba(0,0,0,.72);color:#fff;border-radius:999px;padding:8px 14px;font-size:15px;line-height:1.4";
const bigBtn = "background:#fff;color:#000;border-radius:14px;padding:16px 0;font-size:18px;font-weight:700;text-align:center";
const subBtn = "background:rgba(0,0,0,.72);color:#fff;border:1px solid rgba(255,255,255,.6);border-radius:14px;padding:14px 0;font-size:16px;text-align:center";

/** 写す。which: 1=入口に並んでいる所 2=歩いている途中 3=立ち位置を決める所 */
export function shot(which: 1 | 2 | 3) {
  const { venue, crowd, pre } = venueAndEntry();
  const { canvas, ui } = stage();
  const view = new StageView(canvas);
  view.resize(W, H);
  const eye = COND.h * 0.93;
  const order = new Map(pre.order.map((o) => [o.no, o.spotId]));
  let placed: Placed[];
  let pose: CamPose;
  let info: Record<string, unknown> = {};
  const lastNo = COND.no - 1;
  if (which === 1) {
    // 194番まで入った所。190〜194番は入口から自分の場所へ歩いている途中、195〜199番は自分の前に並んでいる
    const inside = pre.placed.filter((p) => p.no === 0 || p.no <= 189).map(down);
    const walking: Placed[] = [];
    [190, 191, 192, 193, 194].forEach((no, k) => {
      const s = venue.spots[order.get(no)!];
      const p = crowd.people[no - 1];
      const f = 0.25 + k * -0.04 + (4 - k) * 0.15;
      walking.push(down({ ...p, x: GATE.x + (s.x - GATE.x) * f, z: GATE.z + (s.z - GATE.z) * f, floorY: 0, spotId: -100 - k }));
    });
    const queue: Placed[] = [195, 196, 197, 198, 199].map((no, k) => down({ ...crowd.people[no - 1], x: (k % 2 ? 0.06 : -0.05), z: GATE.z + 0.35 + k * 0.62, floorY: 0, spotId: -200 - k }));
    placed = [...inside, ...walking, ...queue];
    const myZ = GATE.z + 0.35 + 5 * 0.62;
    pose = { x: 0.05, y: eye, z: myZ, yaw: 0, pitch: -0.06, zoom: 1 };
    view.setScene(venue, placed, COND.oshi);
    addMock(view, venue);
    ui.innerHTML = `
      <div style="position:absolute;top:14px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center">
        <div style="${pill}">あなたは <b>200番</b></div><div style="${pill}">いま <b>194番</b> まで入場</div>
      </div>
      <div style="position:absolute;bottom:118px;left:0;right:0;text-align:center"><span style="${pill}">前の人が入っていくのを見ながら、自分の番を待つ</span></div>
      <div style="position:absolute;bottom:34px;left:20px;right:20px;${bigBtn}">自分の番まで早送り</div>`;
  } else {
    placed = pre.placed.map(down);
    view.setScene(venue, placed, COND.oshi);
    const world = addMock(view, venue);
    const free = standable(venue, pre.freeAtTurn, false).filter((s) => s.zone === "floor");
    if (which === 2) {
      pose = { x: 0.1, y: eye, z: GATE.z - 0.15, yaw: 0.05, pitch: -0.2, zoom: 1 };
      // 押した所(見本): 空いている場所のうち、画面の下から1/3ほどに写る物
      const target = free.filter((s) => s.row === 10).sort((a, b) => Math.abs(a.x - 0.8) - Math.abs(b.x - 0.8))[0];
      floorRing(world, target.x, target.z);
      // 押せる床がどれだけ写っているか: 画面の点のうち、床に当たり、その手前に人がいない所
      const mask = view.crowdMask(0, pose, null, -1, 90, 195);
      let floorPx = 0, freeFloorPx = 0;
      for (let j = 0; j < 195; j++) for (let i = 0; i < 90; i++) {
        if (mask[j * 90 + i]) continue;
        const f = floorAt(pose, ((i + 0.5) / 90) * W, ((j + 0.5) / 195) * H);
        if (!f || Math.abs(f.x) > venue.areaHalfW + 0.3 || f.z < 0.6 || f.z > GATE.z) continue;
        floorPx++;
        if (free.some((s) => Math.hypot(s.x - f.x, s.z - f.z) < 0.3)) freeFloorPx++;
      }
      info = { floorShare: floorPx / (90 * 195), freeFloorShare: freeFloorPx / (90 * 195), crowdShare: mask.reduce((a, v) => a + v, 0) / (90 * 195), target: { row: target.row, x: target.x } };
      ui.innerHTML = `
        <div style="position:absolute;top:14px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center">
          <div style="${pill}">あなたの番(200番)</div><div style="${pill}">見回す: 傾ける／なぞる</div>
        </div>
        <div style="position:absolute;bottom:40px;left:0;right:0;text-align:center"><span style="${pill}">床を押すと、そこまで歩く</span></div>`;
    } else {
      // 空いている場所のうち、前から2つ目の列のまん中寄り(見本)
      // 2枚目で押した場所(空いている場所のうち、まん中寄りでいちばん前の列)に立った所
      const spot = free.filter((s) => s.row === 10).sort((a, b) => Math.abs(a.x - 0.8) - Math.abs(b.x - 0.8))[0];
      pose = { x: spot.x, y: eye, z: spot.z, yaw: 0.02, pitch: 0.04, zoom: 1 };
      info = { spot: { row: spot.row, x: spot.x } };
      ui.innerHTML = `
        <div style="position:absolute;top:14px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center">
          <div style="${pill}">前から ${spot.row + 1}列目・${Math.abs(spot.x) < 0.5 ? "まん中" : spot.x > 0 ? "まん中より右" : "まん中より左"}</div>
        </div>
        <div style="position:absolute;bottom:118px;left:0;right:0;text-align:center"><span style="${pill}">ここで撮る？ 決めると、そのまま撮影が始まる</span></div>
        <div style="position:absolute;bottom:34px;left:20px;right:20px;display:flex;gap:10px">
          <div style="flex:1;${subBtn}">もう少し歩く</div><div style="flex:1.4;${bigBtn}">ここに立つ</div>
        </div>`;
    }
  }
  view.clearAll();
  view.render(0, pose, { focusNear: 0, grain: 0 }, { x: 0, y: 0, w: W, h: H });
  return { which, pose, ...info };
}
