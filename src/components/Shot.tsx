// 説明のページの図。本番の画面の写しの上に、番号・囲み・短い説明を重ねる。
// 写しと、番号や囲みの位置は scripts/figures/capture.mjs が本番の画面から撮って作る（手で書かない。画面が変わったら撮り直す）。
// サムネイル・動画・投稿者の絵は幾何学模様に、YouTube の題名・みんなが作った問題の名前は見本の字に差し替えて撮ってある（決まった動画で遊ぶ3つの道具では、題名は本物のまま）。
// 見ている人の画面の向きに合う写しを1枚だけ出す（縦のスマートフォン・横のスマートフォン・パソコン。切り替えは shot.css）。
// 番号は、図の中では data-pic-n、本文では N を使う。同じ番号が図と本文の両方にあるかは npm run verify:figures で確かめる。
import "./shot.css";

export type View = "p" | "l" | "d";
export type ShotData = Partial<Record<View, { w: number; h: number; src?: string; marks: { n: number; label?: string; box: number[]; tag: number[] }[] }>>;
const SEEN: Record<View, string> = { p: "（スマートフォンの縦の画面）", l: "（スマートフォンの横の画面）", d: "（パソコンの画面）" };

/** 本文の番号 */
// 見える数字は読ませず、「（図の3）」をひと続きの字で置く（3回に分けて読まれないように）。後ろの見えない字は、番号と次の字の間で行を変えないための物
export const N = ({ n }: { n: number }) => <><span className="fg-n" data-text-n={n}><span aria-hidden="true">{n}</span><span className="fg-sr">{`（図の${n}）`}</span></span><span aria-hidden="true">{"⁠"}</span></>;

/** 図1枚。tool と id は写しの置き場（public/about/<tool>/<id>-<向き>.webp）。alt は読み上げ用の説明文（題のすぐ後に読まれるので、題と同じ言葉では始めない）。向きで並びが変わる時は、向きごとに渡す */
export function Shot({ tool, id, data, cap, alt }: { tool: string; id: string; data: ShotData; cap: string; alt: string | Partial<Record<View, string>> }) {
  const views = (["p", "l", "d"] as const).filter((v) => data[v]);
  return (
    <figure className={`shot ${views.map((v) => `has-${v}`).join(" ")}`}>
      {views.map((v) => {
        const { w, h, src, marks } = data[v]!;   // src は、中身が同じ別の図の写し（同じ絵を2度読ませないため。scripts/figures/same.mjs が付ける）
        return (
          <div key={v} className={`sh sh-${v}`} style={v === "d" && h / w > 0.7 ? { maxWidth: w } : undefined}>
            <figcaption className="sh-cap">{cap}<span className="sh-view">{SEEN[v]}</span></figcaption>
            <div className="sh-pic" role="img" aria-label={typeof alt === "string" ? alt : alt[v]} style={{ aspectRatio: `${w} / ${h}` }}>
              <img src={`/about/${tool}/${src ?? `${id}-${v}`}.webp`} width={w} height={h} alt="" loading="lazy" decoding="async" />
              {marks.map((m) => <span key={`b${m.n}`} className="sh-box" aria-hidden="true" style={{ left: `${m.box[0]}%`, top: `${m.box[1]}%`, width: `${m.box[2]}%`, height: `${m.box[3]}%` }} />)}
              {marks.map((m) => <span key={m.n} className="sh-tag" aria-hidden="true" data-pic-n={m.n} style={{ left: `${m.tag[0]}%`, top: `${m.tag[1]}%` }}><b>{m.n}</b>{m.label && <span>{m.label}</span>}</span>)}
            </div>
          </div>
        );
      })}
    </figure>
  );
}
