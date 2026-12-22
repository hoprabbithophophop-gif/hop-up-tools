// 計算と 2D canvas で作る手続きテクスチャ（外部素材なし）。
// 光の輪・湯気のように淡く重ねる物と、画素を1つずつ計算する物は、2D canvas を通さず数字の列のまま立体へ渡す。
// iPhone で電車の先頭の丸い面に砂のような粒が見えた。光の輪の絵に粒が混ざると同じ見え方になる事は手元で確かめたが、iPhone で混ざる原因は未確認
import * as THREE from "three";

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d context");
  return [c, ctx];
}

// 再現できる乱数（毎回同じ模様にする）
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export interface TextureKit {
  glow: THREE.Texture; // 柔らかい丸い光
  smoke: THREE.Texture; // 湯気・煙
  stone: THREE.Texture; // 石畳の色
  stoneRough: THREE.Texture;
  wood: THREE.Texture; // 木目
  gravel: THREE.Texture; // 線路の砂利
  stripes: THREE.Texture; // 赤とクリームの斜め縞（使い込み）
  glass: THREE.Texture; // 屋根ガラスの格子
  screen: THREE.Texture; // 案内端末の画面（文字なしの淡いグラデーション）
  window: THREE.Texture; // 暖かい窓明かり
  shopWindow: THREE.Texture; // 店の窓（棚の品物の影つき）
  grime: THREE.Texture; // 汚れ・ムラ（白黒）
  roof: THREE.Texture; // 屋根：暗い鉄板と、星の見える天窓の帯（発光マップ）
  skyGlass: THREE.Texture; // 妻面のガラス（夜空と桟）
  carWindows: THREE.Texture; // 遠くの列車の窓の列
  pool: THREE.Texture; // 床に落ちる光だまり（縦長）
  fade: THREE.Texture; // 中心が白く外へ黒く溶ける（透明度用）
  deckFade: THREE.Texture; // デッキ用：手前は濃く、左右の端と奥で溶ける（透明度用）
  dispose(): void;
}

function tex(c: HTMLCanvasElement, srgb: boolean, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** 数字の列をそのまま模様にする（向き・拡大縮小のならし方は CanvasTexture と同じにそろえる） */
function dataTex(data: Uint8ClampedArray, w: number, h: number, srgb: boolean, repeat = false): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(data.buffer as ArrayBuffer), w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  return finish(t, srgb, repeat);
}
function finish(t: THREE.DataTexture, srgb: boolean, repeat: boolean): THREE.DataTexture {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.flipY = true;
  t.unpackAlignment = 4;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
/** 白のまま、濃さだけが変わる模様。濃さは小数のまま持つ（256段に丸めると、重ねた先に輪の段が見えるため）。
 *  縮小の段は自分で作って渡す（端末に作らせると、小数の絵へ描く拡張の無い端末で模様ごと消えるため） */
function alphaTex(size: number, a: Float32Array): THREE.DataTexture {
  const one = THREE.DataUtils.toHalfFloat(1);
  const level = (v: Float32Array, n: number) => {
    const d = new Uint16Array(n * n * 4).fill(one);
    for (let i = 0; i < v.length; i++) d[i * 4 + 3] = v[i] > 0 ? THREE.DataUtils.toHalfFloat(v[i]) : 0;
    return { data: d, width: n, height: n };
  };
  const levels = [level(a, size)];
  for (let n = size / 2, v = a; n >= 1; n /= 2) {
    const q = new Float32Array(n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * 2 * n * 2 + x * 2;
        q[y * n + x] = (v[i] + v[i + 1] + v[i + n * 2] + v[i + n * 2 + 1]) / 4;
      }
    levels.push(level(q, n));
    v = q;
  }
  const t = finish(new THREE.DataTexture(levels[0].data, size, size, THREE.RGBAFormat, THREE.HalfFloatType), false, false);
  t.mipmaps = levels;
  t.generateMipmaps = false;
  return t;
}
/** 折れ線（位置, 値）の途中の値 */
function ramp(stops: [number, number][], t: number): number {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return stops[i - 1][1] + ((stops[i][1] - stops[i - 1][1]) * (t - stops[i - 1][0])) / (stops[i][0] - stops[i - 1][0]);
  return stops[stops.length - 1][1];
}

function glowTex(): THREE.Texture {
  const stops: [number, number][] = [[0, 1], [0.12, 0.75], [0.35, 0.22], [0.7, 0.05], [1, 0]];
  const a = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) a[y * 128 + x] = ramp(stops, Math.sqrt((x - 63.5) ** 2 + (y - 63.5) ** 2) / 64);
  return alphaTex(128, a);
}

function smokeTex(): THREE.Texture {
  const r = rng(7);
  const a = new Float32Array(128 * 128).fill(1);
  // 淡い丸を40個重ねる（丸の中の画素だけ計算する）
  for (let i = 0; i < 40; i++) {
    const px = 63.5 + (r() - 0.5) * 50;
    const py = 63.5 + (r() - 0.5) * 50;
    const rad = 14 + r() * 30;
    for (let y = Math.max(0, Math.ceil(py - rad)); y <= Math.min(127, py + rad); y++) {
      const w = Math.sqrt(Math.max(0, rad * rad - (y - py) ** 2));
      for (let x = Math.max(0, Math.ceil(px - w)); x <= Math.min(127, px + w); x++) a[y * 128 + x] *= 0.9 + (0.1 * Math.sqrt((x - px) ** 2 + (y - py) ** 2)) / rad;
    }
  }
  // 縁を必ず透明に
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) a[y * 128 + x] = (1 - a[y * 128 + x]) * Math.max(0, 1 - ((x - 64) ** 2 + (y - 64) ** 2) / 4096);
  return alphaTex(128, a);
}

// 値ノイズ（なめらかな汚れ用）
function valueNoise(w: number, h: number, cell: number, seed: number): Float32Array {
  const r = rng(seed);
  const gw = Math.ceil(w / cell) + 1;
  const gh = Math.ceil(h / cell) + 1;
  const grid = new Float32Array(gw * gh).map(() => r());
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = x / cell;
      const gy = y / cell;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = grid[y0 * gw + x0];
      const b = grid[y0 * gw + x0 + 1];
      const cc = grid[(y0 + 1) * gw + x0];
      const d = grid[(y0 + 1) * gw + x0 + 1];
      out[y * w + x] = a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy;
    }
  return out;
}

function fbm(w: number, h: number, seed: number): Float32Array {
  const a = valueNoise(w, h, 64, seed);
  const b = valueNoise(w, h, 16, seed + 1);
  const c = valueNoise(w, h, 4, seed + 2);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = a[i] * 0.55 + b[i] * 0.3 + c[i] * 0.15;
  return out;
}

function stoneTex(): [THREE.Texture, THREE.Texture] {
  const S = 256;
  const n = fbm(S, S, 11);
  const img = { data: new Uint8ClampedArray(S * S * 4) };
  const img2 = { data: new Uint8ClampedArray(S * S * 4) };
  const r = rng(3);
  // 石の板（4x4 の不揃いな敷石）
  const tone: number[] = [];
  for (let i = 0; i < 32; i++) tone.push(0.75 + r() * 0.35);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const row = Math.floor(y / 64);
      const off = row % 2 ? 32 : 0;
      const col = Math.floor(((x + off) % S) / 64);
      const lx = (x + off) % 64;
      const ly = y % 64;
      const edge = Math.min(lx, ly, 63 - lx, 63 - ly);
      const joint = edge < 2 ? 0.35 : edge < 4 ? 0.75 : 1;
      const v = (0.16 + n[y * S + x] * 0.12) * tone[row * 4 + col] * joint;
      const i = (y * S + x) * 4;
      img.data[i] = v * 255 * 0.95;
      img.data[i + 1] = v * 255 * 0.95;
      img.data[i + 2] = v * 255 * 1.05;
      img.data[i + 3] = 255;
      // 目地は粗く、石は少し磨かれて光る
      const ro = edge < 3 ? 1 : 0.55 + n[y * S + x] * 0.35;
      img2.data[i] = img2.data[i + 1] = img2.data[i + 2] = ro * 255;
      img2.data[i + 3] = 255;
    }
  return [dataTex(img.data, S, S, true, true), dataTex(img2.data, S, S, false, true)];
}

function woodTex(): THREE.Texture {
  const W = 256;
  const H = 64;
  const n = valueNoise(W, H, 8, 21);
  const img = { data: new Uint8ClampedArray(W * H * 4) };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const grain = 0.5 + 0.5 * Math.sin(y * 0.9 + n[y * W + x] * 6 + Math.sin(x * 0.02) * 2);
      const v = 0.75 + grain * 0.25;
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
      img.data[i + 3] = 255;
    }
  return dataTex(img.data, W, H, true, true);
}

function gravelTex(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = makeCanvas(S, S);
  const r = rng(77);
  g.fillStyle = "#26252a";
  g.fillRect(0, 0, S, S);
  // 小石を重ねる（端をまたぐ物は反対側にも描いて継ぎ目を消す）
  for (let i = 0; i < 2600; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 1.5 + r() * 3.2;
    const v = 40 + r() * 70;
    const warm = r() * 14;
    g.fillStyle = `rgb(${v + warm | 0},${v + warm * 0.6 | 0},${v | 0})`;
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        if (x + dx < -8 || x + dx > S + 8 || y + dy < -8 || y + dy > S + 8) continue;
        g.beginPath();
        g.ellipse(x + dx, y + dy, rad, rad * (0.6 + r() * 0.4), r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
  }
  return tex(c, true, true);
}

function stripesTex(): THREE.Texture {
  const W = 512;
  const H = 64;
  const n = fbm(W, H, 31);
  const img = { data: new Uint8ClampedArray(W * H * 4) };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = Math.floor((x + y) / 48) % 2;
      const wear = n[y * W + x];
      // 赤（くすんだ）とクリーム（黄ばみ）
      let rr = s ? 0.52 : 0.86;
      let gg = s ? 0.12 : 0.8;
      let bb = s ? 0.1 : 0.68;
      // 塗装のはげ（木地が見える）
      if (wear > 0.66) {
        rr = 0.36;
        gg = 0.26;
        bb = 0.17;
      }
      const dirt = 0.78 + wear * 0.25;
      const i = (y * W + x) * 4;
      img.data[i] = rr * dirt * 255;
      img.data[i + 1] = gg * dirt * 255;
      img.data[i + 2] = bb * dirt * 255;
      img.data[i + 3] = 255;
    }
  return dataTex(img.data, W, H, true, false);
}

function glassTex(): THREE.Texture {
  // ガラス面は明るく、鉄の桟は黒（発光マップとして使う）
  const S = 128;
  const n = valueNoise(S, S, 16, 51);
  const img = { data: new Uint8ClampedArray(S * S * 4) };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const fx = x % 32;
      const fy = y % 64;
      const bar = fx < 3 || fy < 2;
      const v = bar ? 0 : 0.55 + n[y * S + x] * 0.45;
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
      img.data[i + 3] = 255;
    }
  return dataTex(img.data, S, S, true, true);
}

function screenTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 96);
  const grd = g.createLinearGradient(0, 0, 0, 96);
  grd.addColorStop(0, "#3a5a78");
  grd.addColorStop(1, "#16283d");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 96);
  // 走査線のごく淡い質感
  g.fillStyle = "rgba(255,255,255,0.04)";
  for (let y = 0; y < 96; y += 3) g.fillRect(0, y, 128, 1);
  const v = g.createRadialGradient(64, 40, 4, 64, 48, 80);
  v.addColorStop(0, "rgba(255,230,190,0.25)");
  v.addColorStop(1, "rgba(0,0,0,0.35)");
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 96);
  return tex(c, true);
}

function windowTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 64);
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, "#ffd9a0");
  grd.addColorStop(0.6, "#f0a85a");
  grd.addColorStop(1, "#a8602a");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const v = g.createRadialGradient(32, 26, 2, 32, 32, 44);
  v.addColorStop(0, "rgba(255,255,240,0.5)");
  v.addColorStop(1, "rgba(60,20,0,0.4)");
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 64);
  return tex(c, true);
}

function shopWindowTex(): THREE.CanvasTexture {
  const W = 256;
  const H = 64;
  const [c, g] = makeCanvas(W, H);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, "#ffcf8a");
  grd.addColorStop(0.55, "#e89a48");
  grd.addColorStop(1, "#7a3e18");
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  const r = rng(91);
  // 棚板と品物の影（瓶・箱・本）
  g.fillStyle = "rgba(40,16,4,0.55)";
  for (const sy of [30, 58]) {
    g.fillRect(0, sy, W, 3);
    let x = 4;
    while (x < W - 8) {
      const w = 5 + r() * 12;
      const h = 8 + r() * 14;
      if (r() < 0.5) {
        g.beginPath();
        g.ellipse(x + w / 2, sy - h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        g.fill();
      } else g.fillRect(x, sy - h, w, h);
      x += w + 3 + r() * 8;
    }
  }
  const v = g.createRadialGradient(W / 2, 10, 4, W / 2, 30, W * 0.6);
  v.addColorStop(0, "rgba(255,245,220,0.35)");
  v.addColorStop(1, "rgba(60,20,0,0.25)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  return tex(c, true);
}

function roofTex(): THREE.CanvasTexture {
  // 横＝アーチに沿った向き、縦＝奥行き方向（繰り返す）
  const W = 512;
  const H = 128;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = "#040509";
  g.fillRect(0, 0, W, H);
  const r = rng(61);
  const bands = [
    [0.2, 0.3],
    [0.44, 0.56],
    [0.7, 0.8],
  ];
  for (const [a, b] of bands) {
    const x0 = a * W;
    const x1 = b * W;
    const grd = g.createLinearGradient(x0, 0, x1, 0);
    grd.addColorStop(0, "#0c1630");
    grd.addColorStop(0.5, "#1a2b55");
    grd.addColorStop(1, "#0c1630");
    g.fillStyle = grd;
    g.fillRect(x0, 0, x1 - x0, H);
    // 星
    for (let i = 0; i < 18; i++) {
      const x = x0 + r() * (x1 - x0);
      const y = r() * H;
      const a2 = 0.35 + r() * 0.65;
      g.fillStyle = `rgba(230,236,255,${a2})`;
      g.fillRect(x, y, r() < 0.2 ? 2 : 1, 1);
    }
    // 天窓の桟
    g.fillStyle = "#020306";
    for (let y = 0; y < H; y += 16) g.fillRect(x0, y, x1 - x0, 2);
    for (let x = x0; x < x1; x += (x1 - x0) / 3) g.fillRect(x, 0, 2, H);
  }
  return tex(c, true, true);
}

function skyGlassTex(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = makeCanvas(S, S);
  const grd = g.createLinearGradient(0, 0, 0, S);
  grd.addColorStop(0, "#0a1430");
  grd.addColorStop(1, "#1c2c56");
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  const r = rng(71);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(230,236,255,${0.3 + r() * 0.7})`;
    g.fillRect(r() * S, r() * S * 0.8, 1, 1);
  }
  g.fillStyle = "#03050a";
  for (let i = 0; i <= 8; i++) g.fillRect((i * S) / 8 - 1, 0, 3, S);
  for (let i = 0; i <= 6; i++) g.fillRect(0, (i * S) / 6 - 1, S, 2);
  return tex(c, true, false);
}

function carWindowsTex(): THREE.CanvasTexture {
  const W = 256;
  const H = 16;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  const r = rng(81);
  for (let x = 8; x < W - 8; x += 20) {
    const k = 0.6 + r() * 0.4;
    g.fillStyle = `rgba(255,${Math.round(190 * k)},${Math.round(110 * k)},${k})`;
    g.fillRect(x, 4, 14, 8);
  }
  return tex(c, true, false);
}

function poolTex(): THREE.Texture {
  // 横は中央が明るい帯、縦は灯ごとの丸い光だまり
  const S = 64;
  const img = { data: new Uint8ClampedArray(S * S * 4) };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (x - S / 2) / (S / 2);
      const dy = (y - S / 2) / (S / 2);
      const v = Math.max(0, 1 - dx * dx) * (0.35 + 0.65 * Math.max(0, 1 - dy * dy));
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
      img.data[i + 3] = 255;
    }
  const t = dataTex(img.data, S, S, true, true);
  return t;
}

function fadeTex(): THREE.Texture {
  const S = 128;
  const data = new Uint8ClampedArray(S * S * 4);
  const stops: [number, number][] = [[0, 255], [0.45, 208], [0.8, 48], [1, 0]];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = ramp(stops, Math.hypot(x + 0.5 - 64, y + 0.5 - 64) / 64);
      data[i + 3] = 255;
    }
  return dataTex(data, S, S, false);
}

function deckFadeTex(): THREE.Texture {
  const S = 128;
  const img = { data: new Uint8ClampedArray(S * S * 4) };
  const sm = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / (S - 1);
      const v = 1 - y / (S - 1); // v=1 が奥
      // 左右の端と手前の端で溶かす。奥の縁（手すり側）は最後まで濃い
      const a = sm(0, 0.22, u) * sm(1, 0.78, u) * sm(0, 0.18, v) * sm(1, 0.985, v);
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = a * 255;
      img.data[i + 3] = 255;
    }
  return dataTex(img.data, S, S, false, false);
}

function grimeTex(): THREE.Texture {
  const S = 128;
  const n = fbm(S, S, 41);
  const img = { data: new Uint8ClampedArray(S * S * 4) };
  for (let i = 0; i < S * S; i++) {
    const v = 0.7 + n[i] * 0.3;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v * 255;
    img.data[i * 4 + 3] = 255;
  }
  return dataTex(img.data, S, S, true, true);
}

/** 模様を1枚作るごとに breathe を待つ（画面を止めない）。breathe が false を返したら作るのをやめて、作った物を捨てる */
export async function createTextureKitSliced(breathe: () => Promise<boolean>): Promise<TextureKit | null> {
  const made: THREE.Texture[] = [];
  const step = async <T extends THREE.Texture | THREE.Texture[]>(f: () => T): Promise<T | null> => {
    const v = f();
    made.push(...(Array.isArray(v) ? v : [v]));
    return (await breathe()) ? v : null;
  };
  const drop = () => {
    for (const t of made) t.dispose();
    return null;
  };
  const st = await step(() => stoneTex());
  if (!st) return drop();
  const [stone, stoneRough] = st;
  const parts: Partial<Record<keyof Omit<TextureKit, "dispose" | "stone" | "stoneRough">, () => THREE.Texture>> = {
    glow: glowTex,
    smoke: smokeTex,
    wood: woodTex,
    gravel: gravelTex,
    stripes: stripesTex,
    glass: glassTex,
    screen: screenTex,
    window: windowTex,
    shopWindow: shopWindowTex,
    grime: grimeTex,
    roof: roofTex,
    skyGlass: skyGlassTex,
    carWindows: carWindowsTex,
    pool: poolTex,
    fade: fadeTex,
    deckFade: deckFadeTex,
  };
  const kit: Record<string, THREE.Texture> = { stone, stoneRough };
  for (const [k, f] of Object.entries(parts)) {
    const t = await step(f!);
    if (!t) return drop();
    kit[k] = t;
  }
  const all = { ...kit } as unknown as Omit<TextureKit, "dispose">;
  return {
    ...all,
    dispose() {
      for (const t of Object.values(kit)) t.dispose();
    },
  };
}

export function createTextureKit(): TextureKit {
  const [stone, stoneRough] = stoneTex();
  const kit = {
    glow: glowTex(),
    smoke: smokeTex(),
    stone,
    stoneRough,
    wood: woodTex(),
    gravel: gravelTex(),
    stripes: stripesTex(),
    glass: glassTex(),
    screen: screenTex(),
    window: windowTex(),
    shopWindow: shopWindowTex(),
    grime: grimeTex(),
    roof: roofTex(),
    skyGlass: skyGlassTex(),
    carWindows: carWindowsTex(),
    pool: poolTex(),
    fade: fadeTex(),
    deckFade: deckFadeTex(),
  };
  return {
    ...kit,
    dispose() {
      for (const t of Object.values(kit)) t.dispose();
    },
  };
}
