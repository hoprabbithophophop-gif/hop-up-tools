// スマートフォンを横にした時に、道具の画面の代わりに「縦に持つと遊べます」だけを出す（Hop 2026-12-14「推し転の作り流用したらいい」）。
// 出す条件と言い回しは推し転（public/oshiten/index.html の #rot）と同じ。違う所は3つ:
// - 横幅 500px 以上も条件に足す。縦に持ったまま文字を打つと、キーボードで画面が低くなり「横」と数える端末があるため
// - 指で触る端末だけにする。パソコンの低い窓には出さない
// - 幕を重ねずに、道具の画面を隠す。YouTube のプレーヤーの前には物を重ねられない（YouTube API 規約）。隠す間は動画も止める
// 道具の画面は消さずに持っておくので、縦に戻すと続きから使える。動画は自動では再生しない（灰toダイヤモンドと同じ）
import { useEffect, useState, type ReactNode } from "react";
import { PAUSE_PLAYERS_EVENT } from "../lib/pageWave";

const SIDEWAYS = "(orientation: landscape) and (max-height: 520px) and (min-width: 500px) and (pointer: coarse)";
/** 横にされて画面を隠した時の合図（クロスワードがタイムを止めるのと、ありがとビート・振り練習が動画を止めるのに使う） */
export const SIDEWAYS_EVENT = "portrait-only:sideways";

// 動画を全画面で見ている間は出さない（全画面のまま横にして見るのは普通の見方）
const isSideways = () => window.matchMedia(SIDEWAYS).matches && !document.fullscreenElement;

export default function PortraitOnly({ text, children }: { text: string; children: ReactNode }) {
  const [sideways, setSideways] = useState(isSideways);
  useEffect(() => {
    const mq = window.matchMedia(SIDEWAYS), update = () => setSideways(isSideways());
    update();
    mq.addEventListener("change", update);
    document.addEventListener("fullscreenchange", update);
    return () => { mq.removeEventListener("change", update); document.removeEventListener("fullscreenchange", update); };
  }, []);
  useEffect(() => {
    if (!sideways) return;
    window.dispatchEvent(new Event(PAUSE_PLAYERS_EVENT));
    window.dispatchEvent(new Event(SIDEWAYS_EVENT));
  }, [sideways]);
  return (
    <>
      <div style={{ display: "contents", visibility: sideways ? "hidden" : undefined }}>{children}</div>
      {sideways && (
        <div role="status" data-testid="portrait-only" style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 1.5rem", textAlign: "center", touchAction: "none", background: "#1c1828", color: "#fff", fontSize: 16, fontWeight: 800 }}>
          {text}
        </div>
      )}
    </>
  );
}
