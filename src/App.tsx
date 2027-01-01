import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { BrowserRouter, Routes, Route, useLocation, useNavigationType, matchRoutes, type Location } from "react-router-dom";
import TeloppOverlay from "./components/TeloppOverlay";
import { pageDataReady } from "./lib/pageReady";
import { titleFor } from "./lib/pageMeta";
import ErrorBoundary from "./components/ErrorBoundary";
import PortraitOnly, { sidewaysNote } from "./components/PortraitOnly";
import { WAVE_COLOR, coverScreen, guardPlayers, hasEmbeddedPlayer, holdUntilReady, iconFontReady, isWaveExcluded, prefersReducedMotion, revealScreen, showAreaAfterWave, supportsWave } from "./lib/pageWave";

// ルートごとにコード分割（初期バンドルサイズを削減して LCP を改善）。
// 読み込み関数を表にしておき、ページ移動の演出中に次のページを先に読み込む。
const ROUTES: { path: string; load: () => Promise<{ default: ComponentType }> }[] = [
  { path: "/", load: () => import("./pages/TopPage") },
  { path: "/fc-ticket", load: () => import("./pages/fc-ticket/FcTicketPage") },
  { path: "/fc-ticket/about", load: () => import("./pages/fc-ticket/FcTicketAboutPage") },
  { path: "/youtube", load: () => import("./pages/youtube/YouTubePage") },
  { path: "/youtube/pickup", load: () => import("./pages/youtube/YouTubePickupPage") },
  { path: "/youtube/about", load: () => import("./pages/youtube/YouTubeAboutPage") },
  { path: "/the-ballad", load: () => import("./pages/the-ballad/TheBalladPage") },
  // 説明のページ（AdSense の中身の手当て・見本の1枚）
  { path: "/the-ballad/about", load: () => import("./pages/the-ballad/TheBalladAboutPage") },
  { path: "/hi-tension", load: () => import("./pages/hi-tension/HiTensionPage") },
  { path: "/hi-tension/about", load: () => import("./pages/hi-tension/HiTensionAboutPage") },
  { path: "/hai-to-diamond", load: () => import("./pages/hai-to-diamond/HaiToDiamondPage") },
  { path: "/hai-to-diamond/about", load: () => import("./pages/hai-to-diamond/HaiToDiamondAboutPage") },
  // シェアのリンクに乗る色と構図の札つきの住所。ページは同じ物を出す（札は看板の絵と入口の最初の色に使う）
  { path: "/hai-to-diamond/:member/:comp", load: () => import("./pages/hai-to-diamond/HaiToDiamondPage") },
  { path: "/hi-tension/author", load: () => import("./pages/hi-tension/HiTensionAuthorPage") },
  { path: "/hi-tension/practice", load: () => import("./pages/hi-tension/HiTensionPracticePage") },
  { path: "/arigato-beat/beat", load: () => import("./pages/hi-tension/ArigatoBeatTapPage") },
  { path: "/arigato-beat/call", load: () => import("./pages/hi-tension/ArigatoBeatCallPage") },
  { path: "/arigato-beat", load: () => import("./pages/hi-tension/ArigatoBeatQuizPage") },
  { path: "/arigato-beat/about", load: () => import("./pages/hi-tension/ArigatoBeatAboutPage") },
  { path: "/crossword", load: () => import("./pages/crossword/GalleryPage") },
  { path: "/crossword/list", load: () => import("./pages/crossword/GalleryPage") },
  { path: "/crossword/create", load: () => import("./pages/crossword/CrosswordPage") },
  { path: "/crossword/mine", load: () => import("./pages/crossword/MyPuzzlesPage") },
  { path: "/crossword/about", load: () => import("./pages/crossword/CrosswordAboutPage") },
  // 推し転の説明のページだけ。遊び本体（/oshiten/）は React の外の public/oshiten/index.html
  { path: "/oshiten/about", load: () => import("./pages/oshiten/OshitenAboutPage") },
  // 遊ばれた後の問題のヒントだけを差し替える（Hop 決定 2026-10-19。/crossword/:id より先に当てる）
  { path: "/crossword/hints/:id", load: () => import("./pages/crossword/HintsEditPage") },
  // 解く側の練習問題（棚に入れずコードの中に持つ。/crossword/:id より先に当てる）
  { path: "/crossword/tutorial", load: () => import("./pages/crossword/CrosswordPage") },
  { path: "/crossword/:id", load: () => import("./pages/crossword/CrosswordPage") },
  // ランキングだけを見る画面（回は始めない）
  { path: "/crossword/:id/ranking", load: () => import("./pages/crossword/RankingPage") },
  { path: "/news", load: () => import("./pages/news/NewsListPage") },
  { path: "/news/:id", load: () => import("./pages/news/NewsArticlePage") },
  { path: "/privacy", load: () => import("./pages/PrivacyPage") },
  { path: "/terms", load: () => import("./pages/TermsPage") },
  { path: "/rules/fc-ticket", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.FcTicketRules })) },
  { path: "/rules/youtube", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.YouTubeRules })) },
  { path: "/rules/the-ballad", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.TheBalladRules })) },
  { path: "/rules/hi-tension", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.HiTensionRules })) },
  { path: "/rules/arigato-beat", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.ArigatoBeatRules })) },
  { path: "/rules/hai-to-diamond", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.HaiToDiamondRules })) },
  { path: "/rules/crossword", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.CrosswordRules })) },
  { path: "/rules/oshiten", load: () => import("./pages/rules/RulesPage").then((m) => ({ default: m.OshitenRules })) },
  { path: "/sitemap", load: () => import("./pages/SitemapPage") },
  { path: "*", load: () => import("./pages/NotFoundPage") },
];
const PAGES = ROUTES.map((r) => ({ ...r, Page: lazy(r.load) }));

// スマートフォンでは縦の画面だけで使う道具。横にすると案内だけを出す（Hop 2026-12-14）。説明のページは横でも読めるので入れない。
// ハイ！テンションの本編は、横の画面の並びを作ってあるので入れない（横で使えないのは振り練習だけ）
// どの道具に何と出すかは components/PortraitOnly.tsx の sidewaysNote

function preloadPage(pathname: string): Promise<unknown> {
  const hit = matchRoutes(ROUTES.map((r, i) => ({ path: r.path, id: String(i) })), pathname);
  const route = hit && ROUTES[Number(hit[hit.length - 1].route.id)];
  return route ? route.load() : Promise.resolve();
}

// 波で覆ったまま待つ上限。データが届かない時はここで引いて、ページ自身の読み込み中の表示に任せる【仮】
const DATA_WAIT_CAP_MS = 5000;

const nextFrames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

// ページの中身が実際に画面に描かれたら知らせる（読み込み待ちの間は描かれないので呼ばれない）
function MountSignal({ onMount }: { onMount: () => void }) {
  useLayoutEffect(() => { onMount(); });
  return null;
}

// ページ移動の演出（全ページ共通・1箇所）。
// 通常は図形の波で画面を覆い、次のページとアイコンの準備ができてから引く（src/lib/pageWave.ts）。
// 戻る・進む（スワイプやブラウザのボタン）、独自の演出を持つページへの出入り、動きを減らす設定のときは、
// 従来の軽いフェードインにする（iPhone のスワイプで戻る動きと二重にならないように）。
function AnimatedRoutes() {
  const location = useLocation();
  const navType = useNavigationType();
  const pageAreaRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<Location>(location);
  const [fade, setFade] = useState(true);
  const layerRef = useRef<HTMLDivElement>(null);
  const latest = useRef(location);
  latest.current = location;
  const latestType = useRef(navType);
  latestType.current = navType;
  const shownRef = useRef(location);
  shownRef.current = shown;
  // 題名は住所ごとの表（src/data/page-meta.json）から付ける。お知らせの記事のように中身で決まる題名は、ページの側が後から付ける
  useLayoutEffect(() => { document.title = titleFor(shown.pathname); }, [shown.pathname]);
  const busy = useRef(false);
  const started = useRef(false);
  const [firstCover] = useState(() => supportsWave() && !prefersReducedMotion() && !isWaveExcluded(location.pathname));
  const [staticCover, setStaticCover] = useState(firstCover);
  const mountedKey = useRef<string | null>(null);
  const waiters = useRef(new Map<string, () => void>());
  const onPageMount = () => {
    const key = shownRef.current.key;
    mountedKey.current = key;
    waiters.current.get(key)?.();
    waiters.current.delete(key);
  };
  const pageShown = (key: string) =>
    mountedKey.current === key ? Promise.resolve() : new Promise<void>((r) => waiters.current.set(key, r));

  const go = (target: Location, type: string) => {
    const from = shownRef.current.pathname;
    const layer = layerRef.current;
    const area = pageAreaRef.current;
    if (target.pathname === from) { setShown(target); return; }
    if (!layer || !area || type === "POP" || !supportsWave() || prefersReducedMotion() || isWaveExcluded(from) || isWaveExcluded(target.pathname)) {
      setFade(true);
      setShown(target);
      return;
    }
    busy.current = true;
    void (async () => {
      // 出ていくページに動画プレーヤーがあれば、先に空白にしてから覆う
      const stopGuard = guardPlayers(area);
      preloadPage(target.pathname);
      const cover = await coverScreen(layer);
      const dest = latest.current;
      // 覆っている間に入れ替える。次のページが描かれるまで前のページの長さを保ち（途中でページが
      // 空になって高さが縮むと、スクロール位置とツールバーが動いて画面が上下する）、先頭へ移しておく
      area.style.minHeight = `${document.documentElement.scrollHeight}px`;
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      setFade(false);
      setShown(dest);
      await holdUntilReady(layer, pageShown(dest.key).then(() => Promise.all([iconFontReady(), pageDataReady()])).then(nextFrames), DATA_WAIT_CAP_MS);
      // 前のページが外れたので空白を解く。次のページにプレーヤーがあれば見張りがまた空白にする
      if (!hasEmbeddedPlayer(area)) area.style.visibility = "";
      area.style.minHeight = "";
      await revealScreen(layer, cover);
      stopGuard();
      showAreaAfterWave(area);
      busy.current = false;
      if (latest.current !== dest) go(latest.current, latestType.current);
    })();
  };

  // サイトを開いた最初の1回：覆った状態から始め、準備ができたら引く
  useLayoutEffect(() => {
    if (!firstCover || started.current || !layerRef.current || !pageAreaRef.current) return;
    started.current = true;
    const layer = layerRef.current;
    const area = pageAreaRef.current;
    busy.current = true;
    const stopGuard = guardPlayers(area);
    void (async () => {
      const cover = await coverScreen(layer, true);
      setStaticCover(false);
      setFade(false);
      await holdUntilReady(layer, pageShown(location.key).then(() => Promise.all([iconFontReady(), pageDataReady()])).then(nextFrames), DATA_WAIT_CAP_MS);
      await revealScreen(layer, cover);
      stopGuard();
      showAreaAfterWave(area);
      busy.current = false;
      if (latest.current !== shownRef.current) go(latest.current, latestType.current);
    })();
  }, []);

  useEffect(() => {
    if (!busy.current && location !== shownRef.current) go(location, navType);
  }, [location]);

  return (
    <>
      <div ref={pageAreaRef}>
        <Suspense fallback={null}>
          <div key={shown.pathname} className={fade ? "page-fade-in" : undefined}>
            <Routes location={shown}>
              {PAGES.map(({ path, Page }) => {
                const note = sidewaysNote(path);
                return <Route key={path} path={path} element={note ? <PortraitOnly text={note}><Page /></PortraitOnly> : <Page />} />;
              })}
            </Routes>
          </div>
          <MountSignal onMount={onPageMount} />
        </Suspense>
      </div>
      <div
        ref={layerRef}
        className="page-wave"
        aria-hidden="true"
        style={staticCover ? { background: WAVE_COLOR, pointerEvents: "auto" } : undefined}
      />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <TeloppOverlay />
      <ErrorBoundary>
        <Suspense fallback={null}>
          <AnimatedRoutes />
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
