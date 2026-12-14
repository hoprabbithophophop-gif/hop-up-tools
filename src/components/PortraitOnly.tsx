// スマートフォンを横にした時に、道具の画面の代わりに「縦に持つと遊べます」だけを出す（Hop 2026-12-14「推し転の作り流用したらいい」）。
// 出す条件と言い回しは推し転（public/oshiten/index.html の #rot）と同じ。違う所は3つ:
// - 横幅 500px 以上も条件に足す。縦に持ったまま文字を打つと、キーボードで画面が低くなり「横」と数える端末があるため
// - 指で触る、画面の短い辺が 600px 未満の端末だけにする。パソコンの低い窓や、画面を上下に分けたタブレットには出さない
// - 幕を重ねずに、道具の画面を隠す。YouTube のプレーヤーの前には物を重ねられない（YouTube API 規約）。隠す間は動画も止める
// 道具の画面は消さずに持っておくので、縦に戻すと続きから使える。見ていた位置とキーボードの位置も戻す。動画は自動では再生しない（灰toダイヤモンドと同じ）
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PAUSE_PLAYERS_EVENT } from "../lib/pageWave";
import { SIDEWAYS_EVENT, UPRIGHT_EVENT, setHiddenSideways } from "../lib/sideways";

const PLAY = "スマホを縦に持つと遊べます", USE = "スマホを縦に持つと使えます";
/** その住所の道具で、横にした時に出す文。出さない道具は null */
export const sidewaysNote = (path: string) =>
  path.endsWith("/about") ? null
  : path === "/the-ballad" ? USE
  : path === "/arigato-beat" || path === "/hi-tension/practice" || path.startsWith("/crossword") ? PLAY
  : null;

const SIDEWAYS = "(orientation: landscape) and (max-height: 520px) and (min-width: 500px) and (pointer: coarse)";
// 動画を全画面で見ている間は出さない（全画面のまま横にして見るのは普通の見方）。iPhone は全画面かどうかをページから見分けられない
const isSideways = () => window.matchMedia(SIDEWAYS).matches && Math.min(screen.width, screen.height) < 600 && !document.fullscreenElement;

export default function PortraitOnly({ text, children }: { text: string; children: ReactNode }) {
  const [sideways, setSideways] = useState(isSideways);
  const wasRef = useRef(false);
  // 縦で見ていた位置。横にすると画面の幅が変わって位置がずれるので、縦の間に覚えておいて戻す
  const seen = useRef({ y: 0, el: null as HTMLElement | null });

  useEffect(() => {
    const mq = window.matchMedia(SIDEWAYS), update = () => setSideways(isSideways());
    update();
    mq.addEventListener("change", update);
    document.addEventListener("fullscreenchange", update);
    return () => {
      mq.removeEventListener("change", update);
      document.removeEventListener("fullscreenchange", update);
    };
  }, []);

  // 中の部品が動き出す（useEffect）より前に書く
  useLayoutEffect(() => {
    setHiddenSideways(sideways);
    return () => setHiddenSideways(false);
  }, [sideways]);

  useEffect(() => {
    if (sideways) return;
    const s = seen.current;
    // 横になった後に届く送りの知らせは、向きを変えたことによるずれなので覚えない
    const onScroll = () => { if (!isSideways()) s.y = window.scrollY; };
    const onFocus = (e: FocusEvent) => { s.el = e.target instanceof HTMLElement ? e.target : null; };
    const onBlur = (e: FocusEvent) => { if (!isSideways() && !e.relatedTarget && document.hasFocus()) s.el = null; };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
    };
  }, [sideways]);

  useLayoutEffect(() => {
    if (sideways) {
      wasRef.current = true;
      window.dispatchEvent(new Event(PAUSE_PLAYERS_EVENT));
      window.dispatchEvent(new Event(SIDEWAYS_EVENT));
      // 隠れた欄に字が入ったり消えたりしないように、キーボードの位置を外す（Safari は隠しても欄に残る）
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      // 案内の間は、見えない画面にキーを渡さない（Esc で、隠れている窓が閉じないように）
      const stop = (e: KeyboardEvent) => {
        e.stopImmediatePropagation();
        if (e.key === "Backspace") e.preventDefault();   // 前のページへ戻る端末がある
      };
      window.addEventListener("keydown", stop, true);
      return () => window.removeEventListener("keydown", stop, true);
    }
    if (!wasRef.current) return;
    wasRef.current = false;
    const { y, el } = seen.current;
    // 見せる所を自分で決める画面（クロスワードの「再開」）は、合図を受け取って preventDefault する
    const place = () => {
      if (!window.dispatchEvent(new Event(UPRIGHT_EVENT, { cancelable: true }))) return;
      // 見え方をゆっくり変える部品は、戻した直後はまだ隠れていて位置を受け取れないので、毎回当て直す
      if (el?.isConnected && document.activeElement !== el) el.focus({ preventScroll: true });
      window.scrollTo({ top: y, behavior: "instant" });
    };
    place();
    // 並べ直しの後と、ページの長さが変わる動き（約0.3秒）の後に、もう一度合わせる。その間に人が触ったら動かさない
    const done = new AbortController();
    for (const t of ["touchstart", "pointerdown", "wheel", "keydown"]) window.addEventListener(t, () => done.abort(), { capture: true, passive: true, signal: done.signal });
    const again = () => { if (!done.signal.aborted) place(); };
    requestAnimationFrame(() => requestAnimationFrame(again));
    const last = window.setTimeout(() => { again(); done.abort(); }, 450);
    return () => { clearTimeout(last); done.abort(); };
  }, [sideways]);

  return (
    <>
      <div style={{ display: "contents", visibility: sideways ? "hidden" : undefined }}>{children}</div>
      {/* 読み上げの箱は先に置いておき、横にした時に文だけ入れる（箱ごと足すと読まれないことがあるため） */}
      <div role="status">{sideways && (
        <div data-testid="portrait-only" style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 1.5rem", textAlign: "center", touchAction: "none", background: "#1c1828", color: "#fff", fontSize: 16, fontWeight: 800 }}>
          {text}
        </div>
      )}</div>
    </>
  );
}
