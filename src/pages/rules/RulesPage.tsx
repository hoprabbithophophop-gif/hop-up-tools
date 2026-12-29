import { useEffect, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { s } from "../news/style";
import { RULES, RULES_TITLE } from "./rules";
import RulesVideo from "./RulesVideo";

// 道具ごとの「使い方の決まりと守ってほしいこと」（/rules/<道具>）。中身は rules.ts。
// 住所を道具の下（/crossword/rules など）に置かないのは、受付係（functions/crossword/[id].ts など）と、
// 横向きの案内（components/PortraitOnly.tsx）に取られないようにするため。

const SITE_TITLE = "hop-up-tools | ハロプロファン向けツール集";
const { color: _c, ...backBase } = s.back;
const back: CSSProperties = { ...backBase, padding: "11px 0", margin: "-11px 0 calc(1.5rem - 11px)" };
const ul: CSSProperties = { listStyle: "disc", paddingLeft: "1.25rem", margin: "0 0 0.8rem" };
const li: CSSProperties = { marginBottom: "0.5rem" };
const footLink: CSSProperties = { ...s.link, display: "inline-block", padding: "10px 0" };

const List = ({ items }: { items: string[] }) => <ul style={ul}>{items.map((t) => <li key={t} style={li}>{t}</li>)}</ul>;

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

      <h2 style={s.h2}>守らないと、こうなります</h2>
      {r.videos.map((v, i) => <section key={v.file} style={{ marginTop: i ? "2rem" : 0 }}>
        {/* 2本目は、押した時だけ流す（2つが同時に動くと、どちらを見ればよいか分からなくなるため） */}
        <RulesVideo src={`/rules-video/${v.file}.mp4`} poster={`/rules-video/${v.file}.jpg`} label={v.text} auto={i === 0} />
        <p style={s.p}>{v.text}</p>
      </section>)}
      <h2 style={s.h2}>だから、守ってほしいこと</h2>
      <List items={r.ask} />
      <h2 style={s.h2}>使い方の決まり</h2>
      <List items={r.how} />
      <h2 style={s.h2}>配信や動画で紹介する時</h2>
      <List items={r.stream} />

      <h2 style={s.h2}>くわしい決まり</h2>
      <p style={s.p}>
        このページは、利用規約の大事な所をやさしい言葉にした物です。このページと利用規約の内容が違う時は、利用規約が優先されます。
      </p>
      <ul style={ul}>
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
