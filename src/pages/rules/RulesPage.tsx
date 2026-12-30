import { useEffect, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { s } from "../news/style";
import { RULES, RULES_TITLE, type Item } from "./rules";
import RulesVideo from "./RulesVideo";

// 道具ごとの「使い方の決まりと守ってほしいこと」（/rules/<道具>）。中身は rules.ts。
// 住所を道具の下（/crossword/rules など）に置かないのは、受付係（functions/crossword/[id].ts など）と、
// 横向きの案内（components/PortraitOnly.tsx）に取られないようにするため。

const SITE_TITLE = "hop-up-tools | ハロプロファン向けツール集";
const { color: _c, ...backBase } = s.back;
const back: CSSProperties = { ...backBase, padding: "11px 0", margin: "-11px 0 calc(1.5rem - 11px)" };
const h3: CSSProperties = { fontSize: "1.0625rem", fontWeight: 800, lineHeight: 1.55, margin: "0 0 0.25rem" };
const footLink: CSSProperties = { ...s.link, display: "inline-block", padding: "10px 0" };

// 太い字の1文と、その理由。箇条書きにすると字の壁に見えるので、1つずつ間を空ける（Hop 2026-12-30）
const Items = ({ items, as: H = "h3" }: { items: Item[]; as?: "h2" | "h3" }) => items.map((x) => <section key={x.t} style={{ marginBottom: "1.5rem" }}>
  <H style={h3}>{x.t}</H>
  {x.d && <p style={{ margin: 0, color: "#4d5254" }}>{x.d}</p>}
</section>);

function RulesPage({ id }: { id: string }) {
  const r = RULES.find((x) => x.id === id)!;
  const label = /[A-Za-z]$/.test(r.name) ? `${r.name} ` : r.name;
  useEffect(() => {
    document.title = `${label}の${RULES_TITLE} | hop-up-tools`;
    return () => { document.title = SITE_TITLE; };
  }, [label]);
  // 推し転は別のプログラム、/youtube は広告の読み込みを持ち込まないため、ページごと開き直す（AboutPage の reload と同じ）
  const reload = r.id === "youtube" || r.id === "oshiten";
  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><main style={{ ...s.wrap, overflowWrap: "anywhere" }}>
      <Link to={r.path} reloadDocument={reload} className="about-back" style={back}><span aria-hidden="true">← </span>{label}へ</Link>
      <h1 style={s.header}><span style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700 }}>{r.name}</span>{RULES_TITLE}</h1>

      {r.videos.map((v, i) => <div key={v.file} style={{ marginTop: "2rem" }}>
        {/* 2本目は、押した時だけ流す（2つが同時に動くと、どちらを見ればよいか分からなくなるため） */}
        <RulesVideo src={`/rules-video/${v.file}.mp4`} poster={`/rules-video/${v.file}.jpg`} label={v.label} auto={i === 0} />
        <Items items={[v.ask]} as="h2" />
      </div>)}
      <h2 style={s.h2}>ほかに、守ってほしいこと</h2>
      <Items items={r.ask} />
      {r.know.length > 0 && <>
        <h2 style={s.h2}>知っておいてほしいこと</h2>
        <Items items={r.know} />
      </>}

      <h2 style={s.h2}>くわしい決まり</h2>
      <p style={s.p}>
        このページと利用規約の内容が違う時は、利用規約が優先されます。
      </p>
      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
        <li><Link to="/terms" style={footLink}>利用規約</Link></li>
        <li><Link to="/privacy" style={footLink}>プライバシーポリシー</Link></li>
        {r.about && <li><Link to={r.about} style={footLink}>{label}について</Link></li>}
        <li><Link to="/#contact" style={footLink}>お問い合わせ</Link></li>
      </ul>
    </main></div>
  );
}

export const FcTicketRules = () => <RulesPage id="fc-ticket" />;
export const YouTubeRules = () => <RulesPage id="youtube" />;
export const TheBalladRules = () => <RulesPage id="the-ballad" />;
export const HiTensionRules = () => <RulesPage id="hi-tension" />;
export const ArigatoBeatRules = () => <RulesPage id="arigato-beat" />;
export const HaiToDiamondRules = () => <RulesPage id="hai-to-diamond" />;
export const CrosswordRules = () => <RulesPage id="crossword" />;
export const OshitenRules = () => <RulesPage id="oshiten" />;
