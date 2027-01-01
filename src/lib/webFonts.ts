// 字の形（グーグルの字）を、画面を出すのを止めずに読み込む。
// 前は index.html に読み込みの行を直に置いていたので、字の一覧（圧縮して約239KB）が届くまで真っ白だった（2027-01-01 に実機の録画で約9秒）。
// 住所は index.html の <meta name="web-font"> に書いてある。インラインの script は通行のきまり（_headers の CSP）で動かないので、ここから足す。
// 届くまでは端末の字で出て、届いたら替わる（font-display: swap）。

const done = new Map<string, Promise<void>>();

function load(kind: "text" | "icon"): Promise<void> {
  const had = done.get(kind);
  if (had) return had;
  const href = typeof document === "undefined" ? null : document.querySelector<HTMLMetaElement>(`meta[name="web-font"][data-kind="${kind}"]`)?.content;
  const p = !href
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        // 届かなかった時も先へ進む（端末の字のまま）
        link.onload = link.onerror = () => resolve();
        document.head.appendChild(link);
      });
  done.set(kind, p);
  return p;
}

/** 本文の字。ready は、字の一覧が届いた（か届かなかった）時に済む */
export const loadTextFont = () => load("text");

/** アイコンの字。届くまでは、アイコンの名前の英字が見えないように隠しておく（index.html の .icons-on） */
export const loadIconFont = () =>
  load("icon").then(() => {
    document.documentElement.classList.add("icons-on");
  });
