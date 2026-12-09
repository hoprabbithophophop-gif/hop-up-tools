/**
 * WORKER讃歌「職業×動詞当て」（ページの名前とアドレスは【仮】。公開前に Hop が決める）。
 *
 * このページは土台（動画・部屋・お題・区切り・点数）を組み立てて、遊び方を1つ載せるだけ。
 * 何も端末やサーバーに残さない（localStorage も表も使わない）。部屋を閉じれば何も残らない。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import VideoStage, { type VideoClock } from "./stage/VideoStage";
import { CALLS, QUESTION_COUNT, RANGES } from "./stage/song";
import { TOPICS, findTopic, type Topic } from "./stage/topics";
import { MEMBER_COLORS, ROOM_CAPACITY } from "./stage/colors";
import { nextPhase } from "./stage/phase";
import { useRoom, generateRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH, RECONNECT_DELAY_MS } from "./stage/useRoom";
import ScoreBoard, { ColorChip, type ScoreRow } from "./stage/ScoreBoard";
import type { ModeContext, Phase } from "./stage/types";
import { DEFAULT_MODE } from "./modes";

const INK = "#000000";
const SUB = "#585f6c";
const BG = "#f8f9fa";
const SURFACE = "#ffffff";
const SURFACE_LOW = "#f3f4f5";

function randomKey(): string {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  return [...buf].map((n) => n.toString(36)).join("");
}

export default function WorkerSankaPage() {
  // 部屋の中での自分の印。開くたびに作り直し、どこにも残さない
  const me = useMemo(() => randomKey(), []);
  const clockRef = useRef<VideoClock>(null);

  const [code, setCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [myTopicId, setMyTopicId] = useState<string>(TOPICS[0].id);
  // ショート（最初から選んである）かフルか。端末ごとの選択で、どこにも残さない
  const [full, setFull] = useState(false);
  const range = full ? RANGES.full : RANGES.short;
  const rangeRef = useRef(range);
  rangeRef.current = range;
  const [phase, setPhase] = useState<Phase>("before");
  const [playId, setPlayId] = useState(0);
  const [myScores, setMyScores] = useState<Record<string, number>>({});
  const endedRef = useRef(false);
  const phaseRef = useRef<Phase>("before");
  /** 「もう一度」で頭を合わせ直している最中か（届くまで動画の秒を読まない） */
  const recueingRef = useRef(false);

  const room = useRoom({ code, me, color, topicId: myTopicId, phase, scores: myScores });
  const solo = code === null;
  const meMember = room.members.find((m) => m.isMe);
  const isHost = solo || !!meMember?.isHost || room.members.length === 0;

  // お題: 部屋では部屋を作った人の選んだ物。曲が始まったら、その回の終わりまで変えない
  const roomTopic: Topic = findTopic(solo || isHost ? myTopicId : room.roomTopicId) ?? TOPICS[0];
  const [frozenTopic, setFrozenTopic] = useState<Topic | null>(null);
  const topic = phase === "before" ? roomTopic : frozenTopic ?? roomTopic;
  const roomTopicRef = useRef(roomTopic);
  roomTopicRef.current = roomTopic;

  // 区切り（曲の前・最中・後）を、動画の秒から決める
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const c = clockRef.current;
      if (!c) return;
      // 「もう一度」の直後は、頭合わせが YouTube に届くまで、前の回の終わり近くの秒と「再生中」が残って見える。
      // それを読むと、すぐまた「後」に戻ってしまう（2026-12-09 手元で確認）。頭合わせを受け付けた知らせが来るまで読まない
      if (recueingRef.current) return;
      const next = nextPhase(phaseRef.current, c.getSec(), c.isPlaying(), endedRef.current, rangeRef.current);
      if (next !== phaseRef.current) {
        if (phaseRef.current === "before" && next !== "before") setFrozenTopic(roomTopicRef.current);
        phaseRef.current = next;
        setPhase(next);
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  const onStateChange = useCallback((state: number) => {
    // 頭を合わせ直した直後にも YouTube は「終わり」を1回知らせてくることがある（2026-12-07 手元で確認）。
    // 実際に流れ始めたら印を消し、流れている間に来た「終わり」だけを本物として扱う
    // 頭合わせを受け付けた知らせ（-1=読み込み直し, 5=頭合わせ済み）。YouTube からの知らせは順に届くので、
    // これより後に来る秒は頭合わせの後の物
    if (state === -1 || state === 5) recueingRef.current = false;
    if (state === 1) endedRef.current = false;
    if (state === 0) endedRef.current = true;
  }, []);

  const playAgain = () => {
    recueingRef.current = true;
    endedRef.current = false;
    phaseRef.current = "before";
    setPhase("before");
    setFrozenTopic(null);
    setMyScores({});
    setPlayId((n) => n + 1);
    clockRef.current?.recue();
  };

  // ショート／フルを切り替えたら、曲の前なら新しい範囲の頭に合わせ直す（再生はしない）
  const firstRangeRef = useRef(true);
  useEffect(() => {
    if (firstRangeRef.current) {
      firstRangeRef.current = false;
      return;
    }
    if (phaseRef.current !== "before") return;
    recueingRef.current = true;
    endedRef.current = false;
    clockRef.current?.recue();
  }, [full]);

  // 同じ色を先に使っている人がいたら、選び直してもらう
  useEffect(() => {
    if (solo || !color) return;
    const mine = room.members.findIndex((m) => m.isMe);
    const earlier = room.members.findIndex((m) => !m.isMe && m.color === color);
    if (earlier >= 0 && (mine < 0 || earlier < mine)) setColor(null);
  }, [room.members, color, solo]);

  // 途中で部屋を抜けた人の点も、この画面を閉じるまでは並べておく（メモリの中だけ）
  const seenRef = useRef(new Map<string, { color: string; score: number | null }>());
  for (const m of room.members) {
    seenRef.current.set(m.key, { color: m.color, score: room.scores[m.key] ?? seenRef.current.get(m.key)?.score ?? null });
  }

  const reportScores = useCallback((scores: Record<string, number>) => {
    setMyScores((prev) => (JSON.stringify(prev) === JSON.stringify(scores) ? prev : scores));
  }, []);
  const getVideoSec = useCallback(() => clockRef.current?.getSec() ?? null, []);

  const ctx: ModeContext = {
    me,
    members: room.members,
    solo,
    topic,
    phase,
    calls: CALLS,
    getVideoSec,
    playId,
    reportScores,
    sendAll: room.sendAll,
    sendTo: room.sendTo,
    onMessage: room.onMessage,
  };
  const Mode = DEFAULT_MODE.Component;

  const leaveRoom = () => {
    setCode(null);
    setColor(null);
    setCodeInput("");
    seenRef.current.clear();
  };

  const scoreRows: ScoreRow[] = solo
    ? [{ key: me, color: INK, score: myScores[me] ?? 0, isMe: true, left: false }]
    : [...seenRef.current.entries()].map(([key, v]) => ({
        key,
        color: v.color,
        score: room.scores[key] ?? v.score,
        isMe: key === me,
        left: !room.members.some((m) => m.key === key),
      }));

  const inRoomNoColor = !solo && room.status === "open" && !color;

  return (
    <div style={{ minHeight: "100dvh", background: BG, color: INK, fontFamily: "Inter, 'Noto Sans JP', system-ui, sans-serif" }}>
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "12px 12px 24px", display: "flex", flexDirection: "column", gap: 12 }}>
        <header style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, letterSpacing: "-0.02em" }}>WORKER讃歌</h1>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: SUB }}>BEYOOOOONDS</span>
        </header>

        <VideoStage ref={clockRef} onStateChange={onStateChange} range={range} />

        {!solo && (
          <RoomStrip
            code={code!}
            status={room.status}
            members={room.members}
            onLeave={leaveRoom}
          />
        )}

        {inRoomNoColor && (
          <section style={{ display: "flex", flexDirection: "column", gap: 8, background: SURFACE, padding: 12 }}>
            <p style={caption}>自分の色</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {MEMBER_COLORS.map((c) => {
                const taken = room.takenColors.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={taken}
                    aria-label={taken ? "使われている色" : "この色にする"}
                    onClick={() => setColor(c)}
                    style={{
                      width: 44,
                      height: 44,
                      border: "none",
                      borderRadius: 0,
                      background: c,
                      opacity: taken ? 0.15 : 1,
                      cursor: taken ? "default" : "pointer",
                    }}
                  />
                );
              })}
            </div>
          </section>
        )}

        {phase === "before" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={caption}>お題{!isHost && "（部屋を作った人が選びます）"}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
              {TOPICS.map((t) => {
                const active = t.id === roomTopic.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    disabled={!isHost && !active}
                    onClick={() => isHost && setMyTopicId(t.id)}
                    style={{
                      minHeight: 44,
                      padding: "0 14px",
                      border: "none",
                      borderRadius: 0,
                      background: active ? INK : SURFACE,
                      color: active ? "#ffffff" : isHost ? INK : "#9aa0a6",
                      fontSize: 15,
                      fontWeight: 700,
                      fontFamily: "inherit",
                      cursor: isHost ? "pointer" : "default",
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {phase === "before" && (
          <button
            type="button"
            role="switch"
            aria-checked={full}
            onClick={() => setFull((f) => !f)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minHeight: 44,
              padding: 0,
              border: "none",
              background: "transparent",
              color: INK,
              fontSize: 15,
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer",
              alignSelf: "flex-start",
            }}
          >
            <span
              aria-hidden
              style={{ position: "relative", width: 44, height: 24, background: full ? INK : "#c4c7cc", transition: "background 0.15s" }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 3,
                  left: full ? 23 : 3,
                  width: 18,
                  height: 18,
                  background: SURFACE,
                  transition: "left 0.15s",
                }}
              />
            </span>
            フルバージョン
          </button>
        )}

        {room.status !== "full" && <Mode ctx={ctx} />}

        {phase === "after" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={caption}>点数</p>
            <ScoreBoard rows={scoreRows} outOf={QUESTION_COUNT} solo={solo} />
            <button type="button" onClick={playAgain} style={primaryButton}>
              もう一度
            </button>
          </section>
        )}

        {solo && phase === "before" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 8, background: SURFACE_LOW, padding: 12 }}>
            <p style={caption}>みんなで遊ぶ</p>
            <button
              type="button"
              style={secondaryButton}
              onClick={() => {
                seenRef.current.clear();
                setCode(generateRoomCode());
              }}
            >
              部屋をつくる
            </button>
            <form
              style={{ display: "flex", gap: 2 }}
              onSubmit={(e) => {
                e.preventDefault();
                const c = normalizeRoomCode(codeInput);
                if (c.length === ROOM_CODE_LENGTH) {
                  seenRef.current.clear();
                  setCode(c);
                }
              }}
            >
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(normalizeRoomCode(e.target.value))}
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                placeholder="合言葉"
                aria-label="合言葉"
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  border: "none",
                  borderRadius: 0,
                  background: SURFACE,
                  padding: "0 12px",
                  fontSize: 18,
                  fontWeight: 700,
                  letterSpacing: "0.2em",
                  fontFamily: "inherit",
                }}
              />
              <button type="submit" disabled={codeInput.length !== ROOM_CODE_LENGTH} style={{ ...secondaryButton, opacity: codeInput.length === ROOM_CODE_LENGTH ? 1 : 0.4 }}>
                入る
              </button>
            </form>
          </section>
        )}

        <footer style={{ fontSize: 10, color: SUB, lineHeight: 1.6, marginTop: 8 }}>
          このサイトはファンによる非公式ツールです。アップフロントグループおよびハロー！プロジェクトとは一切関係ありません。
        </footer>
      </div>
    </div>
  );
}

function RoomStrip({
  code,
  status,
  members,
  onLeave,
}: {
  code: string;
  status: ReturnType<typeof useRoom>["status"];
  members: ReturnType<typeof useRoom>["members"];
  onLeave: () => void;
}) {
  const phaseLabel: Record<Phase, string> = { before: "待っている", during: "曲の最中", after: "終わった" };
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 8, background: SURFACE, padding: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={caption}>合言葉</span>
        <span style={{ fontSize: 24, fontWeight: 900, letterSpacing: "0.2em" }}>{code}</span>
        <button type="button" onClick={onLeave} style={{ ...linkButton, marginLeft: "auto" }}>
          部屋を出る
        </button>
      </div>
      {status === "connecting" && <p style={note}>つないでいます…</p>}
      {status === "error" && <p style={note}>部屋とのつながりが切れました。{RECONNECT_DELAY_MS / 1000}秒後につなぎ直します。</p>}
      {status === "full" && <p style={note}>この部屋は満員です（{ROOM_CAPACITY}人まで）。</p>}
      {status === "open" && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }} aria-label="部屋にいる人">
          {members.map((m) => (
            <span key={m.key} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: SUB }}>
              <ColorChip color={m.color} me={m.isMe} />
              {phaseLabel[m.phase]}
            </span>
          ))}
          {members.length === 0 && <span style={note}>色を選ぶと部屋に入ります</span>}
        </div>
      )}
    </section>
  );
}

const caption: React.CSSProperties = { margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: SUB };
const note: React.CSSProperties = { margin: 0, fontSize: 13, color: SUB };
const primaryButton: React.CSSProperties = {
  minHeight: 48,
  border: "none",
  borderRadius: 0,
  background: INK,
  color: "#ffffff",
  fontSize: 15,
  fontWeight: 700,
  fontFamily: "inherit",
  cursor: "pointer",
};
const secondaryButton: React.CSSProperties = {
  minHeight: 44,
  padding: "0 16px",
  border: "none",
  borderRadius: 0,
  background: SURFACE,
  color: INK,
  fontSize: 15,
  fontWeight: 700,
  fontFamily: "inherit",
  cursor: "pointer",
};
const linkButton: React.CSSProperties = {
  minHeight: 44,
  padding: "0 8px",
  border: "none",
  background: "transparent",
  color: SUB,
  fontSize: 13,
  fontFamily: "inherit",
  cursor: "pointer",
};
