// ベスポジ — 自分なりのベストなポジションを見つける(リリイベの撮影可能タイムに向けたリハーサル)。
// 条件選び → 入場 → 1曲撮る → 点数 → 答え合わせ → 同じ並びでやり直す。
// 全部この端末の中で動かす。入力した身長などは端末の外へ出さない。
import { useEffect, useMemo, useRef, useState } from "react";
import { MEMBERS, SONG_LEN, buildVenue } from "./sim/model";
import type { Spot, VenueKind } from "./sim/model";
import { genCrowd, simulateEntry } from "./sim/crowd";
import { findBest, heatMap, standable } from "./sim/analyze";
import type { BestResult } from "./sim/analyze";
import { selfSatisfaction } from "./sim/run";
import type { RunSetup } from "./sim/run";
import { MEMBER_COLORS, MEMBER_COLOR_NAMES } from "./stage3d";
import TopMap, { heatColor, spotLabel } from "./TopMap";
import ShootView from "./ShootView";
import type { RunRecord } from "./ShootView";
import ReplayView from "./ReplayView";
import { requestTilt } from "./orientation";
import type { TiltPermission } from "./orientation";

interface Cond { seed: number; no: number; venue: VenueKind; women: boolean; oshi: number; hCm: number }
interface Attempt { n: number; spot: string; hCm: number; score: number; satisfaction: number }
type Phase = "setup" | "entry" | "shoot" | "scoring" | "result";

const H_MIN = 140, H_MAX = 190;
const newSeed = () => 100000 + Math.floor(Math.random() * 900000);

const label = "text-xs font-bold text-secondary";
const fieldGap = { marginTop: "1.6rem" };
const optBtn = (on: boolean) => ({
  minHeight: 48, padding: "0 1rem", fontSize: 14, fontWeight: 700,
  background: on ? "#000" : "#fff", color: on ? "#fff" : "#191c1d",
});
const mainBtn = { minHeight: 52, padding: "0 1.6rem", fontSize: 15, fontWeight: 700, background: "#000", color: "#fff", width: "100%" };
const subBtn = { minHeight: 48, padding: "0 1rem", fontSize: 14, fontWeight: 700, background: "#fff", color: "#191c1d" };

export default function BestPositionPage() {
  const [cond, setCond] = useState<Cond>(() => ({
    seed: newSeed(), no: 1 + Math.floor(Math.random() * 300), venue: "mall", women: false,
    oshi: Math.floor(Math.random() * MEMBERS), hCm: 150,
  }));
  const [phase, setPhase] = useState<Phase>("setup");
  const [spotId, setSpotId] = useState(-1);
  const [confirmed, setConfirmed] = useState(false);
  const [shown, setShown] = useState(0);
  const [tilt, setTilt] = useState<TiltPermission>("unsupported");
  const [rec, setRec] = useState<RunRecord | null>(null);
  const [best, setBest] = useState<BestResult | null>(null);
  const [heat, setHeat] = useState<Float32Array | null>(null);
  const [progress, setProgress] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const bestCache = useRef(new Map<string, BestResult>());
  // 番号の欄に打っている途中の文字(空も許す)。欄を離れたら、決まった値の表示に戻す
  const [noText, setNoText] = useState<string | null>(null);
  const [seedText, setSeedText] = useState<string | null>(null);

  useEffect(() => { document.title = "ベスポジ 自分なりのベストなポジションを見つける | hop-up-tools"; }, []);

  const venue = useMemo(() => buildVenue(cond.venue), [cond.venue]);
  const crowd = useMemo(() => genCrowd(cond.seed, venue), [cond.seed, venue]);
  const no = Math.min(venue.tickets, Math.max(1, cond.no));
  // 自分の番が来るまでの入場
  const pre = useMemo(() => simulateEntry(venue, crowd, no, -1), [venue, crowd, no]);
  // 自分が立った後、最後の人までの入場
  const full = useMemo(() => (spotId >= 0 ? simulateEntry(venue, crowd, no, spotId) : null), [venue, crowd, no, spotId]);
  const selectable = useMemo(() => new Set(standable(venue, pre.freeAtTurn, cond.women).map((x) => x.id)), [pre, venue, cond.women]);
  const extraIds = useMemo(() => crowd.extras.map((e) => e.spotId), [crowd]);

  // 条件が変わったら、同じ並びでの記録は別物になるので空にする
  const condKey = `${cond.seed}|${cond.venue}|${no}|${cond.women}|${cond.oshi}`;
  const lastKey = useRef(condKey);
  useEffect(() => {
    if (lastKey.current !== condKey) { lastKey.current = condKey; setAttempts([]); }
  }, [condKey]);

  // 入場の様子を番号順に出す
  const preCount = pre.order.length;
  const allCount = full ? full.order.length : preCount;
  const targetCount = confirmed ? allCount : preCount;
  const shownRef = useRef(0);
  shownRef.current = shown;
  useEffect(() => {
    if (phase !== "entry") return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const cur = shownRef.current;
      if (cur >= targetCount) { if (cur > targetCount) setShown(targetCount); return; }
      const next = Math.min(targetCount, cur + Math.max(1, Math.round(dt * 90)));
      shownRef.current = next;
      setShown(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, targetCount]);

  const occupied = useMemo(() => {
    const set = new Set<number>(extraIds);
    const order = full && confirmed ? full.order : pre.order;
    for (let i = 0; i < Math.min(shown, order.length); i++) if (order[i].spotId !== spotId) set.add(order[i].spotId);
    return set;
  }, [extraIds, full, confirmed, pre, shown, spotId]);

  // 入場の図で、人の点をその人の推しの衣装の色にする(推しの立ち位置側に寄っていく様子が見える)
  const tint = useMemo(() => {
    const m = new Map<number, string>();
    const order = full && confirmed ? full.order : pre.order;
    for (const o of order) if (o.no !== no) m.set(o.spotId, MEMBER_COLORS[crowd.people[o.no - 1].oshi]);
    for (const e of crowd.extras) m.set(e.spotId, MEMBER_COLORS[e.person.oshi]);
    return m;
  }, [full, confirmed, pre, crowd, no]);

  const setup: RunSetup | null = useMemo(() => {
    if (!full || spotId < 0) return null;
    return { venue, placed: full.placed, spot: venue.spots[spotId], h: cond.hCm / 100, oshi: cond.oshi };
  }, [full, spotId, venue, cond.hCm, cond.oshi]);

  const enter = () => { setSpotId(-1); setConfirmed(false); setShown(0); setRec(null); setPhase("entry"); };
  const retry = () => { setConfirmed(false); setShown(preCount); setRec(null); setPhase("entry"); };
  const start = async () => {
    // 傾きの許可は、指で押したこの処理の中で求める(iPhone の決まり)
    const p = await requestTilt();
    setTilt(p);
    setPhase("shoot");
  };

  const onDone = (r: RunRecord) => {
    setRec(r);
    setPhase("scoring");
    setProgress(0);
    const s = setup!;
    const key = `${condKey}|${cond.hCm}`;
    void (async () => {
      let b = bestCache.current.get(key);
      let hm: Float32Array | null = null;
      try {
        if (!b) { b = await findBest(venue, crowd, no, s.h, s.oshi, cond.women, setProgress); bestCache.current.set(key, b); }
        hm = await heatMap(venue, s.placed, s.h, s.oshi);
      } catch (e) {
        console.error(e);
      }
      const mine = r.state.sum / SONG_LEN;
      const score = b && b.value > 0.001 ? Math.round(100 * Math.min(1, mine / b.value)) : 0;
      setBest(b ?? null);
      setHeat(hm);
      setAttempts((a) => [...a, { n: a.length + 1, spot: spotLabel(venue, s.spot), hCm: cond.hCm, score, satisfaction: selfSatisfaction(r.state) }]);
      setPhase("result");
      window.scrollTo(0, 0);
    })();
  };

  // 確認用の口(開発時だけ)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__bp = {
      ...(window.__bp || {}),
      page: {
        cond, phase, spotId, shown, attempts, best, rec: rec && { sum: rec.state.sum, kneeTotal: rec.state.kneeTotal, behindSum: rec.state.behindSum, behindBlockedByMe: rec.state.behindBlockedByMe, ticks: rec.ticks },
        heat: heat && Array.from(heat),
        setCond: (c: Partial<Cond>) => setCond((x) => ({ ...x, ...c })),
        setShown, setSpotId,
        selectable: Array.from(selectable),
        order: (full && confirmed ? full.order : pre.order),
        spots: venue.spots,
      },
    };
  });

  const quick = (kind: "back" | "front" | "side" | "upper") => {
    const list = Array.from(selectable).map((id) => venue.spots[id]);
    const fl = list.filter((s) => s.zone === "floor");
    let s: Spot | undefined;
    if (kind === "back") s = fl.sort((a, b) => (b.row - a.row) * 2 + Math.abs(a.x) - Math.abs(b.x))[0];
    else if (kind === "front") s = fl.sort((a, b) => (a.row - b.row) * 2 + Math.abs(a.x) - Math.abs(b.x))[0];
    else s = list.filter((x) => x.zone === kind).sort((a, b) => Math.abs(a.x) + Math.abs(a.z + 0.5) - Math.abs(b.x) - Math.abs(b.z + 0.5))[0];
    if (s) { setSpotId(s.id); setConfirmed(false); }
  };
  const nudge = (dx: number, dz: number) => {
    const cur = venue.spots[spotId];
    if (!cur) return;
    let bestS: Spot | null = null, bd = Infinity;
    for (const id of selectable) {
      const s = venue.spots[id];
      const along = (s.x - cur.x) * dx + (s.z - cur.z) * dz;
      if (along < 0.2) continue;
      const across = Math.abs((s.x - cur.x) * dz) + Math.abs((s.z - cur.z) * dx);
      const d = along + across * 2 + (s.zone !== cur.zone ? 3 : 0);
      if (d < bd) { bd = d; bestS = s; }
    }
    if (bestS) { setSpotId(bestS.id); setConfirmed(false); }
  };

  if (phase === "shoot" && setup) {
    return <ShootView setup={setup} tilt={tilt} onDone={onDone} onCancel={retry} />;
  }

  const last = attempts[attempts.length - 1];
  const hStepper = (
    <div className="flex items-center" style={{ gap: 8, marginTop: 6 }}>
      <button type="button" style={{ ...subBtn, width: 48 }} aria-label="身長を1cm下げる" onClick={() => setCond((c) => ({ ...c, hCm: Math.max(H_MIN, c.hCm - 1) }))}>−</button>
      <input type="range" min={H_MIN} max={H_MAX} step={1} value={cond.hCm} aria-label="身長" onChange={(e) => setCond((c) => ({ ...c, hCm: Number(e.target.value) }))} style={{ flex: 1, height: 48, accentColor: "#000" }} />
      <button type="button" style={{ ...subBtn, width: 48 }} aria-label="身長を1cm上げる" onClick={() => setCond((c) => ({ ...c, hCm: Math.min(H_MAX, c.hCm + 1) }))}>＋</button>
      <span className="font-bold" style={{ minWidth: 64, textAlign: "right", fontSize: 16 }}>{cond.hCm}cm</span>
    </div>
  );

  return (
    <div className="bg-surface text-on-surface min-h-screen">
      <main style={{ maxWidth: 640, padding: "1.6rem 1rem 3.2rem" }}>
        <a href="/" className="text-xs text-secondary">← トップ</a>
        <h1 style={{ marginTop: "0.8rem", lineHeight: 1.2 }}>
          <span className="font-black" style={{ fontSize: "2rem", letterSpacing: "-0.02em" }}>ベスポジ</span>
          <span className="font-bold" style={{ fontSize: "0.875rem", marginLeft: "0.6rem" }}>自分なりのベストなポジションを見つける</span>
        </h1>
        <p className="text-sm text-secondary" style={{ marginTop: "0.4rem" }}>リリイベの撮影可能タイムに向けたリハーサル</p>

        {phase === "setup" && (
          <section aria-label="条件">
            <div style={fieldGap}>
              <p className={label}>身長</p>
              {hStepper}
            </div>
            <div style={fieldGap}>
              <p className={label}>整理番号(1〜{venue.tickets})</p>
              <div className="flex items-center" style={{ gap: 8, marginTop: 6 }}>
                <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} value={noText ?? String(cond.no)} aria-label="整理番号"
                  onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ""); setNoText(v); if (v) setCond((c) => ({ ...c, no: Math.min(venue.tickets, Math.max(1, Number(v))) })); }}
                  onBlur={() => setNoText(null)}
                  style={{ width: 112, height: 48, padding: "0 0.8rem", fontSize: 16, fontWeight: 700, background: "#fff" }} />
                <span className="font-bold">番</span>
                <button type="button" style={subBtn} onClick={() => { setNoText(null); setCond((c) => ({ ...c, no: 1 + Math.floor(Math.random() * venue.tickets) })); }}>くじで引く</button>
              </div>
            </div>
            <div style={fieldGap}>
              <p className={label}>会場</p>
              <div className="flex" style={{ gap: 2, marginTop: 6 }}>
                <button type="button" aria-pressed={cond.venue === "livehouse"} style={optBtn(cond.venue === "livehouse")} onClick={() => setCond((c) => ({ ...c, venue: "livehouse" }))}>ライブハウス型</button>
                <button type="button" aria-pressed={cond.venue === "mall"} style={optBtn(cond.venue === "mall")} onClick={() => setCond((c) => ({ ...c, venue: "mall" }))}>商業施設型</button>
              </div>
            </div>
            <div style={fieldGap}>
              <p className={label}>エリア</p>
              <div className="flex" style={{ gap: 2, marginTop: 6 }}>
                <button type="button" aria-pressed={!cond.women} style={optBtn(!cond.women)} onClick={() => setCond((c) => ({ ...c, women: false }))}>一般エリア</button>
                <button type="button" aria-pressed={cond.women} style={optBtn(cond.women)} onClick={() => setCond((c) => ({ ...c, women: true }))}>女性限定エリア</button>
              </div>
            </div>
            <div style={fieldGap}>
              <p className={label}>推し(衣装の色)</p>
              <div className="flex flex-wrap" style={{ gap: 8, marginTop: 6 }}>
                {MEMBER_COLORS.map((c, i) => (
                  <button key={c} type="button" aria-pressed={cond.oshi === i} aria-label={MEMBER_COLOR_NAMES[i]} onClick={() => setCond((x) => ({ ...x, oshi: i }))}
                    style={{ width: 48, height: 48, background: c, outline: cond.oshi === i ? "3px solid #000" : "none", outlineOffset: 2 }} />
                ))}
              </div>
              <p className="text-sm" style={{ marginTop: 6 }}>{MEMBER_COLOR_NAMES[cond.oshi]}の衣装の人形</p>
            </div>
            <div style={fieldGap}>
              <p className={label}>観客の並びの番号</p>
              <div className="flex items-center" style={{ gap: 8, marginTop: 6 }}>
                <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={6} value={seedText ?? String(cond.seed)} aria-label="観客の並びの番号"
                  onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ""); setSeedText(v); if (v) setCond((c) => ({ ...c, seed: Number(v) })); }}
                  onBlur={() => setSeedText(null)}
                  style={{ width: 128, height: 48, padding: "0 0.8rem", fontSize: 16, fontWeight: 700, background: "#fff" }} />
                <button type="button" style={subBtn} onClick={() => { setSeedText(null); setCond((c) => ({ ...c, seed: newSeed() })); }}>並びを変える</button>
              </div>
              <p className="text-sm text-secondary" style={{ marginTop: 6 }}>同じ番号なら、観客は同じ並びになります。</p>
            </div>
            <div style={{ marginTop: "2.4rem" }}>
              <button type="button" style={mainBtn} onClick={enter}>入場する</button>
            </div>
          </section>
        )}

        {phase === "entry" && (
          <section aria-label="入場">
            <p className="font-bold" style={{ marginTop: "1.6rem", fontSize: 16 }} role="status">
              {shown < preCount ? `入場中 ${pre.order[Math.max(0, shown - 1)]?.no ?? 1}番まで` : !confirmed ? `${no}番、あなたの番。空いている場所から立ち位置を選ぶ` : shown < allCount ? "後ろの番号が入場中" : "入場が終わりました"}
            </p>
            <div style={{ marginTop: 8 }}>
              <TopMap venue={venue} occupied={occupied} selectable={shown >= preCount && !confirmed ? selectable : undefined} selected={spotId >= 0 ? spotId : undefined}
                onPick={shown >= preCount && !confirmed ? (id) => setSpotId(id) : undefined} tint={tint} memberColors={MEMBER_COLORS} oshi={cond.oshi} label="上から見た会場図" />
            </div>
            <p className="text-xs text-secondary" style={{ marginTop: 4 }}>ステージの上の印 = 人形の立ち位置(白い枠が推し) / 色のついた四角 = 人がいる場所(色はその人の推し) / 白い枠 = 選べる空き / 黒 = 自分</p>
            {shown < preCount && <button type="button" style={{ ...subBtn, marginTop: 12 }} onClick={() => setShown(preCount)}>とばす</button>}
            {shown >= preCount && !confirmed && (
              <>
                <div className="flex flex-wrap" style={{ gap: 4, marginTop: 12 }}>
                  <button type="button" style={subBtn} onClick={() => quick("front")}>いちばん前の空き</button>
                  <button type="button" style={subBtn} onClick={() => quick("back")}>正面の後ろ</button>
                  {venue.kind === "mall" && <button type="button" style={subBtn} onClick={() => quick("side")}>ステージ横</button>}
                  {venue.kind === "mall" && <button type="button" style={subBtn} onClick={() => quick("upper")}>上の階</button>}
                </div>
                {spotId >= 0 && (
                  <div className="flex items-center flex-wrap" style={{ gap: 4, marginTop: 8 }}>
                    <span className="text-sm" style={{ marginRight: 8 }}>{spotLabel(venue, venue.spots[spotId])}</span>
                    <button type="button" style={{ ...subBtn, width: 48 }} aria-label="左の空きへ" onClick={() => nudge(-1, 0)}>←</button>
                    <button type="button" style={{ ...subBtn, width: 48 }} aria-label="前の空きへ" onClick={() => nudge(0, -1)}>↑</button>
                    <button type="button" style={{ ...subBtn, width: 48 }} aria-label="後ろの空きへ" onClick={() => nudge(0, 1)}>↓</button>
                    <button type="button" style={{ ...subBtn, width: 48 }} aria-label="右の空きへ" onClick={() => nudge(1, 0)}>→</button>
                  </div>
                )}
                <div style={fieldGap}>
                  <p className={label}>身長</p>
                  {hStepper}
                </div>
                <div style={{ marginTop: "1.6rem" }}>
                  <button type="button" style={{ ...mainBtn, opacity: spotId >= 0 ? 1 : 0.4 }} disabled={spotId < 0} onClick={() => setConfirmed(true)}>ここに立つ</button>
                </div>
              </>
            )}
            {confirmed && (
              <div style={{ marginTop: "1.6rem" }}>
                <p className="text-sm">{spotLabel(venue, venue.spots[spotId])} / {cond.hCm}cm / {MEMBER_COLOR_NAMES[cond.oshi]}の衣装の人形を撮る / 1曲 {SONG_LEN}秒</p>
                <button type="button" style={{ ...mainBtn, marginTop: 12 }} onClick={start}>撮影をはじめる</button>
                <button type="button" style={{ ...subBtn, marginTop: 8 }} onClick={() => { setConfirmed(false); setShown(preCount); }}>立ち位置を選び直す</button>
              </div>
            )}
            <button type="button" style={{ ...subBtn, marginTop: 24 }} onClick={() => setPhase("setup")}>条件を変える</button>
          </section>
        )}

        {phase === "scoring" && (
          <section aria-label="採点中" style={{ marginTop: "2.4rem" }}>
            <p className="font-bold" role="status">採点中 {Math.round(progress * 100)}%</p>
            <div style={{ height: 4, background: "#e1e3e4", marginTop: 8 }}><div style={{ height: 4, width: `${progress * 100}%`, background: "#000" }} /></div>
          </section>
        )}

        {phase === "result" && setup && rec && last && (
          <section aria-label="答え合わせ">
            <div className="grid grid-cols-2" style={{ gap: 2, marginTop: "1.6rem" }}>
              <div style={{ background: "#fff", padding: "1rem" }}>
                <p className={label}>点数</p>
                <p className="font-black" style={{ fontSize: "3.5rem", lineHeight: 1, letterSpacing: "-0.04em", marginTop: 4 }}>{last.score}<span style={{ fontSize: "1rem", letterSpacing: 0 }}> 点</span></p>
                <p className="text-xs text-secondary" style={{ marginTop: 8 }}>この番号・この身長で取れたはずの最良を100とした割合</p>
              </div>
              <div style={{ background: "#fff", padding: "1rem" }}>
                <p className={label}>自己満足度</p>
                <p className="font-black" style={{ fontSize: "3.5rem", lineHeight: 1, letterSpacing: "-0.04em", marginTop: 4 }}>{last.satisfaction}</p>
                <p className="text-xs text-secondary" style={{ marginTop: 8 }}>膝を曲げた時間のぶん上がる。点数には入らない</p>
              </div>
            </div>

            <h2 className="font-bold" style={{ marginTop: "2.4rem", fontSize: 16 }}>同じ並びでの記録</h2>
            <table className="text-sm" style={{ width: "100%", marginTop: 8, borderCollapse: "collapse", background: "#fff" }}>
              <thead>
                <tr className="text-xs text-secondary" style={{ textAlign: "left" }}>
                  <th style={{ padding: "0.6rem" }}>回</th><th style={{ padding: "0.6rem" }}>立ち位置</th><th style={{ padding: "0.6rem" }}>身長</th><th style={{ padding: "0.6rem", textAlign: "right" }}>点数</th><th style={{ padding: "0.6rem", textAlign: "right" }}>自己満足度</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.n} style={{ background: a.n % 2 ? "#f3f4f5" : "#fff" }}>
                    <td style={{ padding: "0.6rem" }}>{a.n}</td><td style={{ padding: "0.6rem" }}>{a.spot}</td><td style={{ padding: "0.6rem" }}>{a.hCm}cm</td>
                    <td className="font-bold" style={{ padding: "0.6rem", textAlign: "right" }}>{a.score}</td><td style={{ padding: "0.6rem", textAlign: "right" }}>{a.satisfaction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-secondary" style={{ marginTop: 4 }}>{cond.venue === "mall" ? "商業施設型" : "ライブハウス型"} / {no}番 / 観客の並びの番号 {cond.seed}</p>
            <div style={{ marginTop: 12 }}>
              <button type="button" style={mainBtn} onClick={retry}>同じ並びでやり直す</button>
            </div>

            <h2 className="font-bold" style={{ marginTop: "2.4rem", fontSize: 16 }}>{cond.hCm}cmで推しが見えていた場所</h2>
            <div style={{ marginTop: 8 }}>
              <TopMap venue={venue} occupied={new Set(setup.placed.map((p) => p.spotId))} selected={spotId} heat={heat} bestSpot={best?.spotId} memberColors={MEMBER_COLORS} oshi={cond.oshi} label="上から見た会場図。推しが見えていた場所ほど色が濃い" />
            </div>
            <div className="flex items-center text-xs text-secondary" style={{ gap: 6, marginTop: 6 }}>
              <span>見えない</span>
              {[0, 0.25, 0.5, 0.75, 1].map((v) => <span key={v} style={{ width: 20, height: 12, background: heatColor(v), display: "inline-block" }} />)}
              <span>よく見える</span>
            </div>
            <p className="text-xs text-secondary" style={{ marginTop: 4 }}>太い枠 = 立った場所 / 点線の枠 = この番号で取れた最良の場所 / 白い点 = 人がいた場所</p>

            <h2 className="font-bold" style={{ marginTop: "2.4rem", fontSize: 16 }}>見返す</h2>
            <div style={{ marginTop: 8 }}>
              <ReplayView setup={setup} rec={rec} />
            </div>

            <div className="flex flex-wrap" style={{ gap: 4, marginTop: "2.4rem" }}>
              <button type="button" style={subBtn} onClick={retry}>同じ並びでやり直す</button>
              <button type="button" style={subBtn} onClick={() => setPhase("setup")}>条件を変える</button>
            </div>
          </section>
        )}

        <footer className="text-secondary" style={{ marginTop: "4rem", fontSize: "0.625rem" }}>
          <p>会場・観客・ステージ上の人形・曲はすべて架空のものです。入力した内容はこの端末の外に送信されません。</p>
          <p style={{ marginTop: 4 }}>非公式ファンツール。株式会社アップフロントグループとは無関係です。</p>
        </footer>
      </main>
    </div>
  );
}
