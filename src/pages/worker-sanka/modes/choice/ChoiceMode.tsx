/**
 * 遊び方「選択肢から選ぶ」（ルールブック）。
 *
 * コールの1音目までに、お題の職業に合う動詞を3つから1つ選ぶ。
 * 締め切りの瞬間に正解を大きく出す（声に出したくなる方を選ぶ、コンセプトの2本目）。
 * 点数は正解の数だけで、土台には「自分に何点」だけを渡す。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { ModeContext, PlayMode } from "../../stage/types";
import { DECOYS } from "./decoys";
import {
  acceptAnswer,
  isClosed,
  scoreOf,
  shuffleOptions,
  slotAt,
  upcomingAt,
  verdictOf,
  type Answer,
  type ChoiceOption,
} from "./judge";

/** 締め切りの後、正解を大きく出しておく長さ（秒）【仮】 */
const REVEAL_SEC = 1.6;
/** 1か所目の残りの帯を、締め切りの何秒前から縮め始めるか【仮】 */
const FIRST_OPEN_SEC = 10;
/** 最後の共通コールを、その秒の何秒前から出すか【仮】 */
const FINAL_LEAD_SEC = 0.6;

/**
 * 締め切りの試しの形（Hop が確認用ページで比べるため）。アドレスに ?timing=end を付けた時だけ、
 * 3択をそのコールの1音目で出し、最後の1音で締め切る。付けない時は今の形
 * （前のコールの1音目で次の3択を出し、そのコールの1音目で締め切る）。
 */
const TIMING_END = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("timing") === "end";

const INK = "#000000";
const SUB = "#585f6c";
const SURFACE_LOW = "#f3f4f5";
const SURFACE = "#ffffff";

type View = {
  /** 今答えられるか所。全部終わっていたら -1 */
  slot: number;
  /** 正解を大きく出しているか所。出していなければ -1 */
  reveal: number;
  /** 最後の共通コールを出しているか */
  final: boolean;
  /** 次に締め切りが来るか所（開く前の間も含む）。全部過ぎていたら -1 */
  upcoming: number;
};

function ChoiceModeView({ ctx }: { ctx: ModeContext }) {
  const { topic, calls, phase, playId } = ctx;
  const questionCalls = calls.slice(0, calls.length - 1);
  const deadlines = useMemo(() => questionCalls.map((c) => (TIMING_END ? c.endSec : c.sec)), [questionCalls]);
  const opens = useMemo(() => (TIMING_END ? questionCalls.map((c) => c.sec) : undefined), [questionCalls]);
  const finalSec = calls[calls.length - 1].sec;

  const [answers, setAnswers] = useState<Answer[]>([]);
  const answersRef = useRef<Answer[]>([]);
  const maxSeenRef = useRef(-Infinity);
  const [view, setView] = useState<View>({ slot: TIMING_END ? -1 : 0, reveal: -1, final: false, upcoming: 0 });
  const barRef = useRef<HTMLDivElement>(null);
  // 回ごとに選択肢の並びを変えるための種（端末の中だけ。どこにも残さない）
  const salt = useMemo(() => Math.floor(Math.random() * 1e9), [playId]); // eslint-disable-line react-hooks/exhaustive-deps

  // もう一度遊ぶ時は答えを消す
  useEffect(() => {
    answersRef.current = [];
    setAnswers([]);
    maxSeenRef.current = -Infinity;
    setView({ slot: TIMING_END ? -1 : 0, reveal: -1, final: false, upcoming: 0 });
  }, [playId, topic.id]);

  // 点数は「自分に何点」だけを土台へ渡す。締め切りを過ぎたか所の分だけ数える
  // （押した直後に点が増えると、正解が締め切りの前に分かってしまうため）
  const settled = answers.filter((a) => isClosed(a.slot, deadlines, maxSeenRef.current));
  void view; // 締め切りを過ぎるたびに view が変わり、ここが数え直される
  const score = scoreOf(settled);
  const { reportScores, me } = ctx;
  useEffect(() => {
    reportScores({ [me]: score });
  }, [reportScores, me, score]);

  // 動画の秒を毎コマ読んで、答えられるか所・正解を出すか所を決める
  const getVideoSec = ctx.getVideoSec;
  useEffect(() => {
    if (phase !== "during") return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = getVideoSec();
      if (t === null) return;
      if (t > maxSeenRef.current) maxSeenRef.current = t;
      const slot = slotAt(t, deadlines, opens);
      let reveal = -1;
      for (let i = 0; i < deadlines.length; i++) {
        if (t > deadlines[i] && t <= deadlines[i] + REVEAL_SEC) reveal = i;
      }
      const final = t >= finalSec - FINAL_LEAD_SEC;
      const upcoming = upcomingAt(t, deadlines);
      setView((v) =>
        v.slot === slot && v.reveal === reveal && v.final === final && v.upcoming === upcoming ? v : { slot, reveal, final, upcoming },
      );
      // 締め切りまでの残りを、細い帯の長さで見せる（毎コマ描き直さず、帯の幅だけを変える）
      const bar = barRef.current;
      if (bar) {
        if (slot >= 0) {
          const open = opens ? opens[slot] : slot === 0 ? deadlines[0] - FIRST_OPEN_SEC : deadlines[slot - 1];
          const left = Math.min(1, Math.max(0, (deadlines[slot] - t) / Math.max(0.1, deadlines[slot] - open)));
          bar.style.transform = `scaleX(${left})`;
        } else {
          bar.style.transform = "scaleX(0)";
        }
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [phase, getVideoSec, deadlines, opens, finalSec]);

  const optionsFor = (slot: number): ChoiceOption[] => {
    const decoys = DECOYS[topic.id]?.[slot] ?? ["", ""];
    return shuffleOptions(
      [
        { id: 0, text: topic.answers[slot] },
        { id: 1, text: decoys[0] },
        { id: 2, text: decoys[1] },
      ],
      salt + playId * 101 + slot,
    );
  };

  const choose = (slot: number, optionId: 0 | 1 | 2) => {
    const atSec = getVideoSec();
    if (atSec === null) return;
    if (atSec > maxSeenRef.current) maxSeenRef.current = atSec;
    const a = acceptAnswer(slot, optionId, atSec, deadlines, maxSeenRef.current, answersRef.current, opens);
    if (!a) return;
    answersRef.current = [...answersRef.current, a];
    setAnswers(answersRef.current);
  };

  if (phase === "before") {
    return (
      <div style={wrap}>
        <p style={caption}>お題</p>
        <p style={{ margin: 0, fontSize: 28, fontWeight: 900, letterSpacing: "-0.02em", color: INK }}>{topic.label}</p>
        <p style={{ margin: 0, fontSize: 14, color: SUB }}>
          {topic.id === "original" ? "次のコールはどれ？ " : `${topic.label}の仕事はどれ？ `}
          {TIMING_END ? "コールを言い終える前に選ぼう。" : topic.id === "original" ? "叫ぶ前に選ぼう。" : "コールが来る前に選ぼう。"}
        </p>
      </div>
    );
  }

  if (phase === "after") {
    return (
      <div style={wrap}>
        <p style={caption}>{topic.label}</p>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          {questionCalls.map((_, i) => {
            const v = verdictOf(i, answers);
            const mine = answers.find((a) => a.slot === i);
            const mineText = mine ? optionsFor(i).find((o) => o.id === mine.optionId)?.text : null;
            return (
              <li key={i} style={{ display: "flex", alignItems: "center", gap: 10, background: SURFACE, padding: "8px 10px", fontSize: 15 }}>
                <span style={{ width: 22, fontWeight: 900, color: v === "correct" ? INK : SUB }} aria-label={v === "correct" ? "正解" : v === "wrong" ? "不正解" : "答えなし"}>
                  {v === "correct" ? "○" : v === "wrong" ? "×" : "—"}
                </span>
                <span style={{ fontWeight: 700, color: INK }}>{topic.answers[i]}</span>
                {v === "wrong" && mineText && <span style={{ marginLeft: "auto", color: SUB, fontSize: 13 }}>{mineText}</span>}
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  // 曲の最中
  const { slot, reveal, final, upcoming } = view;
  let big: { text: string; tone: "answer" | "final" | "wait" };
  if (reveal >= 0) big = { text: topic.answers[reveal], tone: "answer" };
  else if (final) big = { text: calls[calls.length - 1].text, tone: "final" };
  else big = { text: upcoming >= 0 ? `${upcoming + 1}／${questionCalls.length}` : "", tone: "wait" };
  const revealVerdict = reveal >= 0 ? verdictOf(reveal, answers) : null;
  const showSlot = slot >= 0 && !(reveal >= 0 && reveal === slot) ? slot : -1;
  const answered = showSlot >= 0 ? answers.find((a) => a.slot === showSlot) : undefined;
  const closed = showSlot >= 0 && isClosed(showSlot, deadlines, maxSeenRef.current);

  return (
    <div style={wrap}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <p style={caption}>{topic.label}</p>
        <p style={{ ...caption, marginLeft: "auto" }} aria-live="polite">
          {score} 点
        </p>
      </div>
      <div
        aria-live="assertive"
        style={{
          minHeight: 64,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          background: big.tone === "wait" ? SURFACE_LOW : INK,
          color: big.tone === "wait" ? SUB : "#ffffff",
          fontSize: big.tone === "wait" ? 16 : 40,
          fontWeight: 900,
          letterSpacing: "-0.02em",
          lineHeight: 1.1,
          padding: "8px 12px",
          textAlign: "center",
        }}
      >
        {big.text}
        {revealVerdict && (
          <span style={{ fontSize: 22 }} aria-label={revealVerdict === "correct" ? "正解" : "不正解"}>
            {revealVerdict === "correct" ? "○" : "×"}
          </span>
        )}
      </div>
      <div style={{ height: 4, background: SURFACE_LOW }}>
        <div ref={barRef} style={{ height: 4, background: INK, transformOrigin: "left center", transform: "scaleX(0)" }} />
      </div>
      {showSlot >= 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }} role="group" aria-label={`${showSlot + 1}つ目のコール`}>
          {optionsFor(showSlot).map((o) => {
            const picked = answered?.optionId === o.id;
            const locked = !!answered || closed;
            return (
              <button
                key={`${showSlot}-${o.id}`}
                type="button"
                aria-pressed={picked}
                disabled={locked && !picked}
                onClick={() => choose(showSlot, o.id)}
                style={{
                  minHeight: 52,
                  border: "none",
                  borderRadius: 0,
                  background: picked ? INK : SURFACE,
                  color: picked ? "#ffffff" : locked ? "#9aa0a6" : INK,
                  fontSize: 22,
                  fontWeight: 800,
                  fontFamily: "inherit",
                  cursor: locked ? "default" : "pointer",
                  touchAction: "manipulation",
                  transition: "background-color 40ms",
                }}
              >
                {o.text}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const wrap: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 8 };
const caption: React.CSSProperties = {
  margin: 0,
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.1em",
  color: SUB,
};

export const choiceMode: PlayMode = { id: "choice", Component: ChoiceModeView };
