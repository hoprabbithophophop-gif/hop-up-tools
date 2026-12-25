// ?an=5&omise=1〜3（お店側の試作）の平面の絵。立体の無い端末と、立体の準備が済むまでの間に出す。
// 店1軒ずつの絵は HeroBack.tsx の物を使い回し、文字の層（miseLayer.tsx）が決めた箱に合わせて置く
import { useEffect, useId, useRef } from "react";
import { SHOPS } from "../copy";
import type { Omise } from "../anPrototype";
import { onMise, readMise } from "../miseLayout";
import { SHOP_SHOTS } from "../shopShots";
import { PILLAR, panelMid, panelScale } from "../pillarShape";
import { shopFront } from "./HeroBack";
import { PillarArt } from "./PillarArt";

const BW = 150;
const BH = 250;

export function MiseArt({ shots, omise }: { shots: boolean; omise: Omise }) {
  const ref = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = Object.fromEntries(["base", "wall", "woodShade", "brass", "shopGlass", "glassSheen", "floor", "wash", "stone"].map((n) => [n, `ms${uid}-${n}`]));
  useEffect(() => {
    const svg = ref.current;
    const hero = svg?.parentElement;
    if (!svg || !hero) return;
    const draw = () => {
      const L = readMise(hero);
      if (!L) return;
      svg.setAttribute("viewBox", `0 0 ${L.W} ${L.H}`);
      const q = <T extends SVGElement>(s: string) => svg.querySelector<T>(s);
      // 壁と床の境目は、一番奥の店の足元の少し上
      const y = Math.max(20, L.farFeet - 4);
      q("[data-wall]")?.setAttribute("height", String(y));
      const fl = q("[data-floor]");
      fl?.setAttribute("y", String(y));
      fl?.setAttribute("height", String(L.H - y));
      q("[data-edge]")?.setAttribute("y", String(y));
      // 歩く形（omise=3）では、壁の柱と床の目地も指の向きへ流れる
      const pitch = L.W / 5;
      const shift = -(((L.walk * pitch * 0.5) % pitch) + pitch) % pitch;
      svg.querySelectorAll<SVGElement>("[data-col]").forEach((c, i) => c.setAttribute("transform", `translate(${(i * pitch + shift).toFixed(1)} 0) scale(1 ${(y / 100).toFixed(3)})`));
      svg.querySelectorAll<SVGElement>("[data-seam]").forEach((c, i) => {
        const x = (i - 6) * pitch + shift;
        c.setAttribute("x1", String(L.W / 2 + (x - L.W / 2) * 0.5));
        c.setAttribute("y1", String(y));
        c.setAttribute("x2", String(L.W / 2 + (x - L.W / 2) * 2.4));
        c.setAttribute("y2", String(L.H));
      });
      const g = q("[data-shops]");
      const order = L.items.map((_, i) => i).sort((a, b) => L.items[a].feet - L.items[b].feet || L.items[a].k - L.items[b].k);
      for (const i of order) {
        const el = g?.querySelector<SVGElement>(`[data-shop="${i}"]`);
        const b = L.items[i];
        if (!el) continue;
        if (omise === 3) {
          // 柱は縦横同じ割合で置き、広告だけを箱の高さに合わせて縮める（立体の three/pillar.ts と同じ）
          const u = b.w / PILLAR.W;
          const k = panelScale(b.h / u);
          el.setAttribute("transform", `translate(${b.cx.toFixed(1)} ${b.feet.toFixed(1)}) scale(${(u / 100).toFixed(5)})`);
          el.querySelector("[data-ad]")?.setAttribute("transform", `translate(0 ${(-panelMid(b.h / u) * 100).toFixed(1)}) scale(${k.toFixed(4)})`);
        } else el.setAttribute("transform", `translate(${(b.cx - b.w / 2).toFixed(1)} ${(b.feet - b.h).toFixed(1)}) scale(${(b.w / BW).toFixed(4)} ${(b.h / BH).toFixed(4)})`);
        g?.appendChild(el);
      }
    };
    draw();
    return onMise(hero, draw);
  }, [omise]);
  return (
    <svg ref={ref} className="ms-art" viewBox="0 0 375 548" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id.wall} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0c1220" /><stop offset="1" stopColor="#2a2a34" /></linearGradient>
        <linearGradient id={id.woodShade} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#000" stopOpacity="0.35" /><stop offset="0.5" stopColor="#fff" stopOpacity="0.06" /><stop offset="1" stopColor="#000" stopOpacity="0.4" /></linearGradient>
        <linearGradient id={id.brass} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e4c88a" /><stop offset="1" stopColor="#8a6a34" /></linearGradient>
        <linearGradient id={id.shopGlass} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe2a8" /><stop offset="0.6" stopColor="#f0b56a" /><stop offset="1" stopColor="#b8702e" /></linearGradient>
        <linearGradient id={id.glassSheen} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.22" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id={id.floor} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c2232" /><stop offset="1" stopColor="#272d3b" /></linearGradient>
        <linearGradient id={id.stone} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#34332f" /><stop offset="0.12" stopColor="#625e56" /><stop offset="0.6" stopColor="#716c62" /><stop offset="1" stopColor="#32312e" /></linearGradient>
      </defs>
      <rect data-wall x="0" y="0" width="100%" height="100" fill={`url(#${id.wall})`} />
      {Array.from({ length: 7 }, (_, i) => (
        <g key={i} data-col>
          <rect x="-3" y="0" width="6" height="100" fill="#1c2436" />
          <rect x="10" y="30" width="54" height="66" fill="#ffc983" opacity="0.13" />
        </g>
      ))}
      <rect data-floor x="0" y="100" width="100%" height="400" fill={`url(#${id.floor})`} />
      <rect data-edge x="0" y="100" width="100%" height="2" fill="#c9a45c" opacity="0.5" />
      {Array.from({ length: 18 }, (_, i) => (
        <line key={i} data-seam stroke="#0b0f17" strokeWidth="1" opacity="0.7" />
      ))}
      <g data-shops>
        {SHOPS.map((s, i) => (
          <g key={s.key} data-shop={i}>
            {omise === 3 ? <PillarArt paint={s.paint} stone={id.stone} shot={shots ? SHOP_SHOTS[s.key] : undefined} /> : shopFront(2, BW - 4, s.paint, i, id, 0, BH, shots ? SHOP_SHOTS[s.key] : undefined)}
          </g>
        ))}
      </g>
    </svg>
  );
}
