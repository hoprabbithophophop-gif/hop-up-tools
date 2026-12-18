import { createRoot } from "react-dom/client";
import { HeroFrontArt as DraftFront } from "./HeroFront";
import { Rabbit } from "./Rabbit";
import { HeroBackArt } from "./HeroBack";
const OrigFront = DraftFront; // 前の絵は控えに移した（比べる時は git の記録から）

// 平面の絵の試験ページ。倉庫には触らない（作り物の札だけ）。?new=0 で前照灯を消す
const q = new URLSearchParams(location.search);
const lit = q.get("new") !== "0";
const showDots = q.get("dots") === "1";
const HeroFrontArt = q.get("orig") === "1" ? OrigFront : DraftFront;
const wide = window.innerWidth >= 700;
const SHOP_PAINT = ["#6b1f2a", "#6b4a1f", "#3d2a5c", "#7a3a24", "#1f4d3a", "#2a3566"];
const SHOP_NAMES = ["推し転", "ハイ！テンション", "灰toダイヤモンド", "ありがとビート", "クロスワード", "The Ballad"];
const front: [string, string, boolean][] = [
  ["train-fc", "FC締切", lit],
  ["train-youtube", "YouTube", lit],
  ["cons-tv", "テレビ", false],
  ["cons-radio", "ラジオ", false],
  ["cons-magazine", "雑誌", false],
  ["cons-ameblo", "アメブロ", false],
];

// 本番の札（station.css の .st-plate）と同じ大きさ・折り方の写し
function Plate({ k, text, isNew, down }: { k: string; text: string; isNew?: boolean; down?: boolean }) {
  const cons = k.startsWith("cons-");
  const train = k.startsWith("train-");
  const cls = ["plate", down ? "down" : "up", cons && "cons", train && "train", wide ? "wide" : "narrow"].filter(Boolean).join(" ");
  return (
    <span className={cls} data-3d-anchor={k}>
      {text}
      {isNew && <span className="new">新着</span>}
      {cons && <span className="state">建設中</span>}
    </span>
  );
}

function App() {
  return (
    <>
      <section className="hero">
        <HeroFrontArt fcNew={lit} ytNew={lit && q.get("yt") !== "0"} fcColor="#1f4d3a" ytColor="#6b1f2a" />
        <span className="label">前側</span>
        <span className="hdr-mock" />
        {front.map(([k, t, n]) => <Plate key={k} k={k} text={t} isNew={n} />)}
        {showDots && front.map(([k]) => <span key={`d${k}`} className="dot" data-3d-anchor={k} />)}
        <span className="kiosk-mock">案内端末</span>
        <span className="rabbit-mock"><Rabbit facing={q.get("rf") === "left" ? "left" : "right"} walking={q.get("rw") === "1"} /></span>
      </section>
      <section className="hero">
        <HeroBackArt colors={SHOP_PAINT} />
        <span className="label">後ろ側</span>
        {SHOP_NAMES.map((n, i) => <Plate key={i} k={`shop-${i}`} text={n} down />)}
      </section>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
