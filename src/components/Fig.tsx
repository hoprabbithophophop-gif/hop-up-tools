// 説明のページの、操作を示す線画の図の部品。
// 画面の写真ではなく、操作のある所だけを枠と線で描き起こす。ボタンの名前・並び・位置の関係は本番の画面に合わせ、縮尺は合わせない。
// 動画・サムネイル・人の写真・題名・人の名前は描かず、枠や「動画の題名」のような一般の言葉に置き換える。
// 番号は、図の中では Mark、本文では N を使う。同じ番号が図と本文の両方にあるかは npm run verify:figures で確かめる。
import type { ReactNode } from "react";
import "./fig.css";

/** 本文の番号 */
// 見える数字は読ませず、「（図の3）」をひと続きの字で置く（3回に分けて読まれないように）。後ろの見えない字は、番号と次の字の間で行を変えないための物
export const N = ({ n }: { n: number }) => <><span className="fg-n" data-text-n={n}><span aria-hidden="true">{n}</span><span className="fg-sr">{`（図の${n}）`}</span></span><span aria-hidden="true">{"\u2060"}</span></>;
/** 図の中の番号 */
export const Mark = ({ n }: { n: number }) => <span className="fg-n" data-pic-n={n}>{n}</span>;

type Pic = { cap: string; alt: string; children: ReactNode };
/** 図1枚。alt は読み上げ用の説明文（題のすぐ後に読まれるので、題と同じ言葉では始めない）。land は、横向きの画面で並びが変わる道具だけに渡す */
export function Fig({ cap, alt, children, land }: Pic & { land?: Pic }) {
  return (
    <figure className={land ? "fg fg-two" : "fg"}>
      <figcaption className="fg-cap"><span className="fg-port">{cap}</span>{land && <span className="fg-land">{land.cap}</span>}</figcaption>
      <div className="fg-pic fg-port" role="img" aria-label={alt}><div className="fg-in" aria-hidden="true">{children}</div></div>
      {land && <div className="fg-pic fg-land" role="img" aria-label={land.alt}><div className="fg-in" aria-hidden="true">{land.children}</div></div>}
    </figure>
  );
}

type P = { children?: ReactNode; n?: number; c?: string };
const num = (n?: number) => (n === undefined ? null : <Mark n={n} />);
/** 横に並べる。c で並べ方を足す（between・center・top・line・grow） */
export const Row = ({ children, c = "" }: P) => <div className={`fg-row ${c.split(" ").filter(Boolean).map((x) => `fg-${x}`).join(" ")}`}>{children}</div>;
export const Col = ({ children, c = "" }: P) => <div className={`fg-col ${c.split(" ").filter(Boolean).map((x) => `fg-${x}`).join(" ")}`}>{children}</div>;
export const Btn = ({ children, n, c = "" }: P) => <span className={`fg-btn ${c && `fg-${c}`}`}>{num(n)}{children}</span>;
export const Field = ({ children, n, c = "" }: P) => <span className={`fg-field ${c && `fg-${c}`}`}>{num(n)}{children}</span>;
export const Box = ({ children, c = "" }: P) => <div className={`fg-box fg-col ${c && `fg-${c}`}`}>{children}</div>;
export const Txt = ({ children, n, c = "" }: P) => <span className={c.split(" ").filter(Boolean).map((x) => `fg-${x}`).join(" ")}>{num(n)}{children}</span>;
export const Video = ({ children = "動画", n }: P) => <div className="fg-video"><span>{num(n)}{children}</span></div>;

const PATHS = {
  search: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12M14.5 14.5 20 20",
  wideTall: "M2 12h10v7H2zM15 5h6v14h-6z",
  plus: "M12 5v14M5 12h14",
  share: "M8.500 10.800l7-4.100M8.500 13.200l7 4.100M18 3a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M6 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M18 16a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5",
  close: "M6 6l12 12M18 6 6 18",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  list: "M3 6h11M3 11h11M3 16h7M17 17V6h4M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  play: "M8 5l11 7-11 7z",
  pause: "M7 5h3v14H7zM14 5h3v14h-3z",
  prev: "M6 5v14M19 5 9 12l10 7z",
  next: "M18 5v14M5 5l10 7-10 7z",
  repeat: "M4 11V7h15M16 4l3 3-3 3M20 13v4H5M8 14l-3 3 3 3",
  shuffle: "M4 6h3l10 12h3M4 18h3l3-4M14 10l3-4h3M18 4l2 2-2 2M18 16l2 2-2 2",
  refresh: "M19 8a8 8 0 1 0 1 4M19 3v5h-5",
  gear: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  hand: "M7 13V6a1.4 1.4 0 0 1 2.8 0v5V4a1.4 1.4 0 0 1 2.8 0v7V5a1.4 1.4 0 0 1 2.8 0v7V7.500a1.400 1.400 0 0 1 2.800 0V15a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4l-2.500-3.500c-.8-1.200 1-2.500 2-1.500z",
  finger: "M9 13V4a1.500 1.500 0 0 1 3 0v7h1.500a1.500 1.500 0 0 1 2.500 0h1.500a1.500 1.500 0 0 1 1.500 1.500V16a5 5 0 0 1-5 5h-1c-2 0-3.500-1-4.500-2.500L5.500 15c-.7-1.200 1-2.300 2-1.300z",
  gem: "M7 5h10l4 5-9 10L3 10zM3 10h18M9 10l3 10 3-10",
  sort: "M4 7h16M4 12h11M4 17h6",
  check: "M4 4h16v16H4z",
} as const;
export const Ico = ({ i, n }: { i: keyof typeof PATHS; n?: number }) => (
  <span className="fg-nw">{num(n)}<span className="fg-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d={PATHS[i]} /></svg></span></span>
);
