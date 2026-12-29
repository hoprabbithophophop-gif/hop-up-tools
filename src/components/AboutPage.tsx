// 道具の説明のページ6枚の器。見た目の定義は src/pages/news/style.ts。
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { s } from "../pages/news/style";
import { PlayCountSection } from "./PlayCount";

// 薄い字は、地の色との濃さの差が 4.5:1 を超える #585f6c にする
const SUB = "#585f6c";
// 押せる高さを 44px にする（字の見た目は変えず、上下の余白だけ広げる）
const { color: _c, ...backBase } = s.back;
const back: CSSProperties = { ...backBase, padding: "11px 0", margin: "-11px 0 calc(1.5rem - 11px)" };
const footLink: CSSProperties = { ...s.link, display: "inline-block", padding: "10px 0" };

// その道具の写しで、見本に差し替えてある物（Hop 2026-12-14「そうしてください」）。動画の題名は、決まった動画で遊ぶ3つ（scripts/figures/lib.mjs の TITLED）では本物のまま
const SAMPLES: Record<string, string> = {
  "hello-video": "YouTube の動画の絵・題名・チャプターの名前",
  "the-ballad": "YouTube の動画の絵と題名",
  "hi-tension": "YouTube の動画の絵",
  "arigato-beat": "YouTube の動画の絵",
  "hai-to-diamond": "YouTube の動画の絵と、コメントの本文や書いた人の名前",
  crossword: "YouTube の動画の絵と題名、問題の中身、作った人の名前やランキングの名前",
};

const SITE_TITLE = "hop-up-tools | ハロプロファン向けツール集";

/** reload は、道具の画面へ移る時にページごと読み直すか（/youtube だけ。広告の読み込みを持ち込まないため。functions/_shared/stripAds.ts）。tool は状態表（src/data/play-count.json）の道具の名前。name は道具の名前、path は道具の住所。justInCase は、ハロプロに限らない道具（クロスワード）だけに付ける。公式サイトへのリンクを出さず、最後の非公式の一文を「念の為書いておきますが」で始める（Hop 2026-12-14・docs/decisions.md） */
export default function AboutPage({ tool, name, path, justInCase = false, reload = false, children }: { tool: string; name: string; path: string; justInCase?: boolean; reload?: boolean; children: ReactNode }) {
  const label = /[A-Za-z]$/.test(name) ? `${name} ` : name;
  useEffect(() => {
    document.title = `${label}について | hop-up-tools`;
    return () => { document.title = SITE_TITLE; };   // 題名を持たない画面へ移った時に、このページの題名が残らないように
  }, [label]);
  // 「#play-count」の付いた住所を直接開いた時・開き直した時は、本文が描かれて先頭に戻された後に、その段落へ動かす。キーボードの位置も見出しへ移す。先に人が触った時は動かさない
  useEffect(() => {
    if (window.location.hash !== "#play-count") return;
    const t = setTimeout(() => {
      const h = document.getElementById("play-count");
      h?.scrollIntoView();
      h?.focus({ preventScroll: true });
    }, 300);
    const stop = () => clearTimeout(t);
    const signs = ["wheel", "touchstart", "pointerdown", "keydown"];
    signs.forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));
    return () => { stop(); signs.forEach((e) => window.removeEventListener(e, stop)); };
  }, []);
  // 印刷のための用意。今出している写しの向きを覚え（shot.css の印刷の決まりで使う）、開き終わったら、まだ読んでいない写しも手の空いた時に読んでおく（印刷を始めてからでは間に合わず、白く抜けるため）
  useEffect(() => {
    const root = document.documentElement;
    const portrait = window.matchMedia("screen and (orientation: portrait), screen and (max-width: 645px), screen and (min-height: 540.02px) and (max-width: 859px)"), low = window.matchMedia("screen and (max-height: 540px)");
    const gone = new AbortController();
    let timer = 0;
    const readAll = () => document.querySelectorAll<HTMLImageElement>(".sh-pic img").forEach((i) => { if (i.loading !== "eager" && i.offsetParent) i.loading = "eager"; });
    // 先読みは1枚ずつ。まとめて読むと、遅い回線で、押した先の画面や送った先の写しが待たされる
    const readNext = () => {
      const i = [...document.querySelectorAll<HTMLImageElement>(".sh-pic img")].find((x) => x.loading !== "eager" && x.offsetParent);
      if (!i) return;
      i.loading = "eager";
      if (i.complete) { timer = window.setTimeout(readNext, 0); return; }
      const go = () => { clearTimeout(timer); timer = window.setTimeout(readNext, 50); };
      i.addEventListener("load", go, { once: true, signal: gone.signal });
      i.addEventListener("error", go, { once: true, signal: gone.signal });
    };
    const later = () => { clearTimeout(timer); timer = window.setTimeout(readNext, 500); };
    const note = () => {
      if (window.matchMedia("print").matches) return;
      root.dataset.shot = portrait.matches ? "p" : low.matches ? "l" : "d";
      if (document.readyState === "complete") later();
    };
    note();
    window.addEventListener("load", later);
    window.addEventListener("beforeprint", readAll);
    portrait.addEventListener("change", note);
    low.addEventListener("change", note);
    return () => {
      gone.abort();
      clearTimeout(timer);
      delete root.dataset.shot;
      window.removeEventListener("load", later);
      window.removeEventListener("beforeprint", readAll);
      portrait.removeEventListener("change", note);
      low.removeEventListener("change", note);
    };
  }, []);
  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><main style={{ ...s.wrap, overflowWrap: "anywhere" }}>
      <Link to={path} reloadDocument={reload} className="about-back" style={back}><span aria-hidden="true">← </span>{label}へ</Link>
      <h1 style={s.header}>{label}について</h1>

      {children}

      <PlayCountSection tool={tool} />

      <h2 style={s.h2}>関連するページ</h2>
      <ul style={{ listStyle: "disc", paddingLeft: "1.25rem", margin: "0 0 0.8rem" }}>
        <li><Link to={path} reloadDocument={reload} style={footLink}>{label}を開く</Link></li>
        <li><Link to={`/rules${path}`} style={footLink}>使い方の決まりと守ってほしいこと</Link></li>
        <li><Link to="/" style={footLink}>hop-up-tools のトップ</Link></li>
        {!justInCase && <li><a href="https://www.helloproject.com/" target="_blank" rel="noopener noreferrer" style={footLink}>ハロー！プロジェクトの公式サイト</a></li>}
      </ul>
      <p style={s.p}>
        うまく動かない時の連絡や要望は、トップページの一番下の<Link to="/#contact" style={s.link}>「お問い合わせ」</Link>から送れます。連絡には、使っている端末と起きた日時も書いてください。
      </p>

      <p style={{ ...s.note, color: SUB, marginTop: "2.5rem" }}>
        このページの図は実際の画面の写しです。{SAMPLES[tool]}は、見本に差し替えています。
      </p>
      <p style={{ ...s.note, color: SUB, marginTop: "0.4rem" }}>
        {justInCase && "念の為書いておきますが"}非公式のファンツールです。株式会社アップフロントグループとは関係がありません。
      </p>
    </main></div>
  );
}
