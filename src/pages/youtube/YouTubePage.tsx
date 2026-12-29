import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePageReady } from '../../lib/pageReady';
import { ChapterPlaylistProvider } from '../../features/videos/context/ChapterPlaylistContext';
import { useChapterPlaylistContext } from '../../features/videos/context/ChapterPlaylistContext';
import { BrowseView } from '../../features/youtube/components/BrowseView';
import { PlayView } from '../../features/youtube/components/PlayView';
import { Player } from '../../features/youtube/components/Player';
import { ExpiredView } from '../../features/youtube/components/ExpiredView';
import { NowPlayingBar } from '../../features/youtube/components/NowPlayingBar';
import { getPlaylistShare, fromShareItem, PLAYLIST_SHARE_LIMIT } from '../../features/videos/hooks/usePlaylistShare';
import type { ChapterQueueItem } from '../../features/videos/types/playlist';

type PageState = 'home' | 'play';
type RestoreStatus = 'idle' | 'loading' | 'done' | 'expired';

// 左右分割（プレイヤー左45vw + 一覧右）を出すのは、実ウィンドウが
// 「横幅 > 縦幅」かつ「分割しても窮屈にならない最低幅以上」のときだけ。
// orientation メディアクエリは端末によって画面(デバイス)の向きを返し、
// 縦長ウィンドウでも landscape 扱いになることがあるため、実寸で判定する。
const MIN_SPLIT_WIDTH = 700;
function isWideLandscape(): boolean {
  return window.innerWidth > window.innerHeight && window.innerWidth >= MIN_SPLIT_WIDTH;
}

export interface SharedPlaylist {
  title: string;
  items: ChapterQueueItem[];
}

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <p className="text-xs text-outline uppercase tracking-widest">読み込み中...</p>
    </div>
  );
}

function ChapterPickupContent() {
  const [searchParams, setSearchParams] = useSearchParams();
  const playlistId = searchParams.get('p');

  const [pageState, setPageState] = useState<PageState>('home');
  const [restoreStatus, setRestoreStatus] = useState<RestoreStatus>(
    playlistId ? 'loading' : 'idle'
  );
  const [sharedPlaylist, setSharedPlaylist] = useState<SharedPlaylist | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [formatFilter, setFormatFilter] = useState<'all' | 'regular' | 'short'>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscape, setIsLandscape] = useState(isWideLandscape);

  const { state, startPlaylist, appendItems, playNext, playPrev } = useChapterPlaylistContext();
  const hasQueue = state.queue.length > 0;
  const currentItem = state.currentIndex !== null ? state.queue[state.currentIndex] ?? null : null;

  const [pendingSharedItems, setPendingSharedItems] = useState<ChapterQueueItem[] | null>(null);

  const homeScrollRef = useRef(0);
  const fullscreenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = 'HELLO! VIDEO | hop-up-tools';
  }, []);

  useEffect(() => {
    const handler = () => setIsLandscape(isWideLandscape());
    window.addEventListener('resize', handler);
    window.addEventListener('orientationchange', handler);
    return () => {
      window.removeEventListener('resize', handler);
      window.removeEventListener('orientationchange', handler);
    };
  }, []);

  const canNativeFullscreen = typeof document.documentElement.requestFullscreen === 'function';

  useEffect(() => {
    if (!canNativeFullscreen) return;
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, [canNativeFullscreen]);

  const toggleFullscreen = useCallback(() => {
    if (canNativeFullscreen) {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        fullscreenRef.current?.requestFullscreen().catch(() => {});
      }
    } else {
      setIsFullscreen(prev => !prev);
    }
  }, [canNativeFullscreen]);

  useEffect(() => {
    if (!playlistId) {
      setRestoreStatus('idle');
      return;
    }
    let cancelled = false;
    setRestoreStatus('loading');

    getPlaylistShare(playlistId).then(share => {
      if (cancelled) return;
      if (!share) {
        setRestoreStatus('expired');
        return;
      }
      const items = share.items.map(fromShareItem);
      setSharedPlaylist({ title: share.title, items });

      // A案: キューの有無に関わらず先にPLAYLIST画面に遷移する。
      // キューがある場合はその上にダイアログを重ねるので、現在のキューを背景で確認しながら判断できる。
      setPageState('play');

      if (state.queue.length > 0) {
        setPendingSharedItems(items);
        setRestoreStatus('done');
      } else {
        appendItems(items);
        setRestoreStatus('done');
      }
    });

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistId]);

  useEffect(() => {
    if (pageState === 'home') {
      const y = homeScrollRef.current;
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    }
  }, [pageState]);

  // キューが空になったら共有バナーとURLパラメータをクリーンアップ
  // 全消去・最後の1件削除・終端到達など、結果的にキューが空になったすべてのケースで発火
  const hadItemsRef = useRef(false);
  useEffect(() => {
    const hasItems = state.queue.length > 0;
    if (hadItemsRef.current && !hasItems) {
      setSharedPlaylist(null);
      setSearchParams({}, { replace: true });
    }
    hadItemsRef.current = hasItems;
  }, [state.queue.length, setSearchParams]);

  const handleGoToHome = useCallback(() => {
    setPageState('home');
  }, []);

  const handleSharedReplace = useCallback(() => {
    if (pendingSharedItems) {
      startPlaylist(pendingSharedItems);
      setPendingSharedItems(null);
      setPageState('play');
    }
  }, [pendingSharedItems, startPlaylist]);

  const handleSharedAppend = useCallback(() => {
    if (pendingSharedItems) {
      appendItems(pendingSharedItems);
      setPendingSharedItems(null);
      setPageState('play');
    }
  }, [pendingSharedItems, appendItems]);

  const handleSharedCancel = useCallback(() => {
    setPendingSharedItems(null);
    setSharedPlaylist(null);
  }, []);

  const isLoading = restoreStatus === 'loading';
  usePageReady(!isLoading);
  const isExpired = restoreStatus === 'expired';

  const isNotPlay = pageState !== 'play';
  const isPlayerActive = state.currentIndex !== null;
  // 左右分割（プレイヤー左 + リスト右）は「縦長(ショート)動画」のときだけ。
  // 横長動画は左右分割にすると左カラムに収まりきらず下に大きな余白が出るため、
  // 上下（プレイヤーを上に横幅いっぱい）にして余白を出さない。
  const currentIsShort = !!currentItem?.isShort;
  const landscapeSplit = isLandscape && isPlayerActive && isNotPlay && !isFullscreen && currentIsShort;
  const showPlayerAtTop = isNotPlay && isPlayerActive && !landscapeSplit;
  const isPlayLandscape = isLandscape && pageState === 'play' && !isFullscreen && currentIsShort;

  const playerWrapClass = isFullscreen
    ? 'fixed inset-0 z-[100] flex flex-col bg-black'
    : isPlayLandscape
      ? 'fixed top-0 left-0 bottom-[68px] z-20 flex flex-col'
    : pageState === 'play'
      ? 'fixed top-0 left-0 right-0 z-20 flex flex-col'
    : landscapeSplit
      ? 'fixed top-[60px] left-0 bottom-[68px] z-20 flex flex-col'
      : 'fixed top-0 left-0 right-0 z-20 flex flex-col';

  // ホーム再生中はプレイヤー直下に「黒バー36px(チャプター名) + 白ストリップ36px(操作)」=72px
  // 黒バー展開時はoverlayになるため、レイアウト計算は折りたたみ時の高さ固定で取る
  const infoStripH = showPlayerAtTop && !isFullscreen ? 72 : 0;

  const playerStyle: React.CSSProperties | undefined = isFullscreen
    ? { height: '100dvh' }
    : isPlayLandscape
      ? { width: '45vw' }
    : pageState === 'play'
      ? { height: state.currentIndex !== null ? 'calc(100vw * 9 / 16)' : '0px', overflow: 'hidden' }
    : landscapeSplit
      ? { width: '45vw' }
      : {
          height: showPlayerAtTop ? `calc(100vw * 9 / 16 + ${infoStripH}px)` : '0px',
          overflow: 'hidden',
        };

  return (
    <div className="yt-page bg-white text-black" style={{ fontFamily: "'Inter', 'Noto Sans JP', sans-serif" }}>
      {/* Loading / Expired オーバーレイ（Player DOMを残すためreturnではなくオーバーレイ） */}
      {isLoading && (
        <div className="fixed inset-0 z-[200] bg-white flex items-center justify-center">
          <p className="text-xs text-outline uppercase tracking-widest">読み込み中...</p>
        </div>
      )}
      {isExpired && (
        <div className="fixed inset-0 z-[200]">
          <ExpiredView />
        </div>
      )}

      {/* 固定ヘッダー */}
      <header className={`fixed top-0 left-0 right-0 z-50 h-[60px] flex items-center gap-4 px-6 bg-white border-b border-outline-variant/20 ${isFullscreen || pageState === 'play' || showPlayerAtTop || isLoading || isExpired ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        <a href="/" className="material-symbols-outlined text-black leading-none" style={{ fontSize: '20px' }}>arrow_back</a>
        <h1 className="text-xl font-black tracking-tighter uppercase flex-1">HELLO! VIDEO</h1>
        {pageState === 'home' && (
          <>
            {/* 説明のページへの入口。ページごと読み直す（/youtube は広告を読み込まない写しを返すため。functions/_shared/stripAds.ts）。幅 375px より狭い画面では、題名が2行に折れないように、右隣との間を詰める */}
            <a href="/youtube/about" className="w-9 h-9 flex items-center justify-center cursor-pointer text-black/40 max-[374px]:-mr-4" aria-label="HELLO! VIDEO について">
              <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>info</span>
            </a>
            <button
              onClick={() => setFormatFilter(prev => prev === 'all' ? 'regular' : prev === 'regular' ? 'short' : 'all')}
              className={`w-9 h-9 flex items-center justify-center cursor-pointer relative ${
                formatFilter === 'all' ? 'text-black/30' : 'text-black'
              }`}
              aria-label={formatFilter === 'all' ? 'すべての動画' : formatFilter === 'regular' ? '通常動画のみ' : 'ショートのみ'}
            >
              {formatFilter === 'all' && (
                <>
                  <span className="material-symbols-outlined leading-none absolute inset-0 flex items-center justify-center" style={{ fontSize: '22px', transform: 'translate(-5px, 9px)' }}>crop_16_9</span>
                  <span className="material-symbols-outlined leading-none absolute inset-0 flex items-center justify-center" style={{ fontSize: '22px', transform: 'translate(9px, 6px)' }}>crop_9_16</span>
                </>
              )}
              {formatFilter === 'regular' && (
                <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>crop_16_9</span>
              )}
              {formatFilter === 'short' && (
                <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>crop_9_16</span>
              )}
            </button>
            <button
              onClick={() => setSearchOpen(prev => !prev)}
              className={`w-9 h-9 flex items-center justify-center cursor-pointer ${
                searchOpen
                  ? 'text-black border-[2.4px] border-b-0 border-black/20'
                  : 'text-black/40'
              }`}
              aria-label="検索"
            >
              <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>search</span>
            </button>
          </>
        )}
      </header>

      {/* YouTube Player */}
      <div ref={fullscreenRef} className={playerWrapClass} style={playerStyle}>
        <div className="flex-1 min-h-0">
          <Player />
        </div>
        {showPlayerAtTop && !isFullscreen && (
          <>
            {/* 黒バー: チャプター名（タップで全文+動画タイトル・投稿日をオーバーレイ表示。動画は縮まない） */}
            <NowPlayingBar currentItem={currentItem} variant="overlay" />
            {/* 白ストリップ: 一覧操作（フィルター + 検索） */}
            <div className="h-9 bg-white border-b border-outline-variant/20 flex items-center px-4 shrink-0">
              <button
                onClick={() => setFormatFilter(prev => prev === 'all' ? 'regular' : prev === 'regular' ? 'short' : 'all')}
                className={`w-9 h-9 flex items-center justify-center cursor-pointer relative ${
                  formatFilter === 'all' ? 'text-black/30' : 'text-black'
                }`}
                aria-label={formatFilter === 'all' ? 'すべての動画' : formatFilter === 'regular' ? '通常動画のみ' : 'ショートのみ'}
              >
                {formatFilter === 'all' && (
                  <>
                    <span className="material-symbols-outlined leading-none absolute inset-0 flex items-center justify-center" style={{ fontSize: '22px', transform: 'translate(-5px, 9px)' }}>crop_16_9</span>
                    <span className="material-symbols-outlined leading-none absolute inset-0 flex items-center justify-center" style={{ fontSize: '22px', transform: 'translate(9px, 6px)' }}>crop_9_16</span>
                  </>
                )}
                {formatFilter === 'regular' && (
                  <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>crop_16_9</span>
                )}
                {formatFilter === 'short' && (
                  <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>crop_9_16</span>
                )}
              </button>
              <div className="flex-1" />
              <button
                onClick={() => setSearchOpen(prev => !prev)}
                className={`w-9 h-9 flex items-center justify-center cursor-pointer ${
                  searchOpen
                    ? 'text-black border-[2.4px] border-b-0 border-black/20'
                    : 'text-black/40'
                }`}
                aria-label="検索"
              >
                <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>search</span>
              </button>
            </div>
          </>
        )}
        {isFullscreen && (
          <div className="h-12 bg-black flex items-center px-4 shrink-0 border-t border-white/10">
            <button
              onClick={playPrev}
              className="shrink-0 w-10 h-10 flex items-center justify-center text-white/70 cursor-pointer"
              aria-label="前のチャプター"
            >
              <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>skip_previous</span>
            </button>
            <p className="flex-1 text-white text-[0.75rem] font-normal truncate text-center px-3">
              {currentItem?.chapterLabel ?? ''}
            </p>
            <button
              onClick={playNext}
              className="shrink-0 w-10 h-10 flex items-center justify-center text-white/70 cursor-pointer"
              aria-label="次のチャプター"
            >
              <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>skip_next</span>
            </button>
            <button
              onClick={toggleFullscreen}
              className="shrink-0 w-10 h-10 flex items-center justify-center text-white/70 cursor-pointer"
              aria-label="全画面を終了"
            >
              <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>fullscreen_exit</span>
            </button>
          </div>
        )}
      </div>

      {/* Home (Browse + Search 統合) */}
      <div
        className={pageState === 'home' ? 'pb-[68px]' : 'hidden'}
        style={
          pageState === 'home'
            ? {
                paddingTop: showPlayerAtTop ? 'calc(100vw * 9 / 16 + 72px)' : '60px',
                ...(landscapeSplit ? { marginLeft: '45vw' } : {}),
              }
            : undefined
        }
      >
        <BrowseView searchOpen={searchOpen} onSearchClose={() => setSearchOpen(false)} formatFilter={formatFilter} showPlayerAtTop={showPlayerAtTop} />
      </div>

      {/* PlayView */}
      <div
        data-testid="play-view"
        className={pageState === 'play' ? 'pb-[68px]' : 'hidden'}
        style={isPlayLandscape ? { marginLeft: '45vw' } : undefined}
      >
        <PlayView sharedPlaylist={sharedPlaylist} onGoHome={handleGoToHome} isLandscapePlay={isPlayLandscape} />
      </div>

      {/* 共有プレイリスト確認ダイアログ */}
      {pendingSharedItems && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60">
          <div className="bg-white w-full max-w-xs mx-4 p-5">
            <p className="text-sm font-bold mb-1">共有プレイリストを受信しました</p>
            <p className="text-[0.65rem] text-black/50 mb-4">
              現在のキューに{state.queue.length}曲あります。どうしますか？
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={handleSharedReplace}
                className="w-full py-2.5 text-xs font-bold uppercase tracking-widest bg-black text-white cursor-pointer"
              >
                置き換えて再生
              </button>
              <button
                onClick={handleSharedAppend}
                className="w-full py-2.5 text-xs font-bold uppercase tracking-widest border border-black/20 text-black cursor-pointer"
              >
                あとで聴く（末尾に追加）
              </button>
              <button
                onClick={handleSharedCancel}
                className="w-full py-1.5 text-[0.6rem] font-bold uppercase tracking-widest text-black/40 cursor-pointer"
              >
                キャンセル
              </button>
            </div>
          </div>
        </div>
      )}

      {/* タブバー */}
      <nav className={`fixed bottom-[20px] left-0 right-0 z-50 h-12 bg-white flex${isFullscreen ? ' hidden' : ''}`}>
        <button
          onClick={handleGoToHome}
          className={`flex-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            pageState === 'home' ? 'text-black' : 'text-black/30'
          }`}
        >
          <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>home</span>
          <span className="text-[0.5rem] font-bold uppercase tracking-widest">Home</span>
        </button>
        <button
          onClick={() => setPageState('play')}
          className={`flex-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer relative ${
            pageState === 'play' ? 'text-black' : 'text-black/30'
          }`}
        >
          <span className="relative inline-block">
            <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>queue_music</span>
            {hasQueue && (
              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-20 h-[6px] bg-black/10 overflow-hidden">
                <span
                  className="block h-full bg-black transition-all duration-300"
                  style={{ width: `${Math.min(state.queue.length / PLAYLIST_SHARE_LIMIT, 1) * 100}%` }}
                />
              </span>
            )}
          </span>
          <span className="text-[0.5rem] font-bold uppercase tracking-widest">Playlist</span>
        </button>
      </nav>

      {/* フッター（住所の文字は、hop-up.dev を公表するまで古い住所。Hop 2026-12-22「帯も直して」） */}
      <div className={`fixed bottom-0 left-0 right-0 z-50 h-[20px] bg-black flex items-center justify-center${isFullscreen ? ' hidden' : ''}`}>
        <span className="text-white text-[0.6rem] font-thin tracking-wide">
          ▶ YouTube · Unofficial Fan Tool · hop-up-tools.pages.dev
        </span>
      </div>
    </div>
  );
}

export default function YouTubePage() {
  return (
    <ChapterPlaylistProvider>
      <ChapterPickupContent />
    </ChapterPlaylistProvider>
  );
}
