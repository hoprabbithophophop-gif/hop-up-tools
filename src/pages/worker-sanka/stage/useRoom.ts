/**
 * 合言葉の部屋（土台が持つ）。
 *
 * たとえるなら回覧板。Supabase の Realtime を「その場で回すだけ・控えは取らない」使い方にする。
 * 表（データベースの棚）には何も書かない。部屋を閉じれば何も残らない。
 *
 * - いる人とその様子（色・お題・区切り・点数）は「いま部屋にいる人の札」（Presence）に持たせる。
 *   後から入った人にも届き、抜ければ札ごと消える。
 * - その場の出来事は回覧板（Broadcast）で回す。「全員に回す」と「特定の人にだけ渡す」の2つの口がある。
 *
 * 守り:
 * - 合言葉は紛らわしい字を除いた32字から4字（約100万通り）。
 * - 部屋の上限は色の数（【仮】8人）。9人目は入れない（画面側の約束で、悪意のある書き換えまでは止められない）。
 * - 届いた札と知らせは、形・大きさ・回数を確かめてから使う。形の合わない物は捨てる。
 * - 「特定の人にだけ渡す」は、同じ部屋の回覧板に宛先を付けて回し、宛先以外の端末は受け取らずに捨てる。
 *   画面には出ないが、端末の中を覗けば読める。覗き見まで防ぐ必要がある遊び方を作る時は、
 *   運び方をこの中で差し替える（遊び方の側は変えなくてよい）。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";
import { ROOM_CAPACITY, isMemberColor } from "./colors";
import type { Member, Phase, RoomMessage } from "./types";

const CHANNEL_BASE = "worker-sanka";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 4;

/** 1つの知らせの中身の大きさの上限（文字数） */
const MAX_BODY_CHARS = 1024;
/** 1人から1秒間に受け取る知らせの上限。超えた分は捨てる */
const MAX_INCOMING_PER_SEC = 10;
/** 自分から1秒間に送る知らせの上限 */
const MAX_OUTGOING_PER_SEC = 10;
/** 札を書き直す間隔の下限（ミリ秒）。続けて変わった時はまとめて1回にする */
const TRACK_DEBOUNCE_MS = 150;
/**
 * 札の書き直しは、この間隔より詰めない（ミリ秒）。
 * Supabase には「1台が札を書き直す回数」の枠があり、超えると部屋から切られる
 * （2026-12-07 手元の確かめで、1秒おきの書き直しで ClientPresenceRateLimitReached が出て切れた）。
 * 枠の正確な数字は公式の説明に無いので、余裕を見て5秒にする【仮】。最後の中身は必ず遅れて届く。
 */
const TRACK_MIN_INTERVAL_MS = 5000;
/** 部屋とのつながりが切れた時、つなぎ直すまで待つ時間（ミリ秒）。すぐつなぎ直すと、また枠にかかるため */
export const RECONNECT_DELAY_MS = 10000;

export function generateRoomCode(): string {
  const buf = new Uint32Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(buf);
  return [...buf].map((n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join("");
}

/** 入力を合言葉の形にそろえる（大文字にし、使わない字を落とし、4字で切る） */
export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .split("")
    .filter((c) => CODE_ALPHABET.includes(c))
    .join("")
    .slice(0, ROOM_CODE_LENGTH);
}

/** 部屋にいる人の札の中身 */
type Card = {
  k: string;
  c: string;
  j: number;
  t: string | null;
  p: Phase;
  s: Record<string, number>;
};

const PHASES: Phase[] = ["before", "during", "after"];

function readCard(raw: unknown): Card | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.k !== "string" || o.k.length === 0 || o.k.length > 40) return null;
  if (!isMemberColor(o.c)) return null;
  if (typeof o.j !== "number" || !Number.isFinite(o.j)) return null;
  const t = typeof o.t === "string" && o.t.length <= 20 ? o.t : null;
  const p = PHASES.includes(o.p as Phase) ? (o.p as Phase) : "before";
  const s: Record<string, number> = {};
  if (o.s && typeof o.s === "object") {
    const entries = Object.entries(o.s as Record<string, unknown>).slice(0, ROOM_CAPACITY);
    for (const [key, v] of entries) {
      if (key.length <= 40 && typeof v === "number" && Number.isFinite(v) && v >= -1000 && v <= 1000) s[key] = v;
    }
  }
  return { k: o.k, c: o.c, j: o.j, t, p, s };
}

export type RoomStatus = "solo" | "connecting" | "open" | "full" | "error";

export type RoomView = {
  status: RoomStatus;
  /** 色を選び終えて部屋に入っている人（入った順） */
  members: Member[];
  /** 他の人が使っている色（自分の色は含まない） */
  takenColors: string[];
  /** 部屋のお題（部屋を作った人が選んだ物）。1人遊びなら自分の選んだ物 */
  roomTopicId: string | null;
  /** 点数の台帳: 誰に何点 */
  scores: Record<string, number>;
  sendAll: (type: string, body: unknown) => void;
  sendTo: (to: string, type: string, body: unknown) => void;
  onMessage: (handler: (m: RoomMessage) => void) => () => void;
};

export function useRoom(opts: {
  /** 合言葉。null なら1人遊び（どこにもつながない） */
  code: string | null;
  me: string;
  /** 選んだ色。null の間は部屋を見ているだけで、入った人には数えない */
  color: string | null;
  topicId: string | null;
  phase: Phase;
  scores: Record<string, number>;
}): RoomView {
  const { code, me, color, topicId, phase, scores } = opts;
  const [cards, setCards] = useState<Card[]>([]);
  const [status, setStatus] = useState<RoomStatus>(code ? "connecting" : "solo");
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const joinedAtRef = useRef<number | null>(null);
  const handlersRef = useRef(new Set<(m: RoomMessage) => void>());
  const memberKeysRef = useRef(new Set<string>());
  const incomingRef = useRef(new Map<string, number[]>());
  const outgoingRef = useRef<number[]>([]);
  const fullRef = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const lastTrackAtRef = useRef(0);
  const trackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCardRef = useRef<Card | null>(null);

  // 合言葉が変わったら、入った時刻を忘れる（つなぎ直しでは忘れない。部屋を作った人の順番を保つため）
  useEffect(() => {
    joinedAtRef.current = null;
    fullRef.current = false;
  }, [code]);

  // 部屋へつなぐ（合言葉が変わったらつなぎ直す）
  useEffect(() => {
    if (!code) {
      setStatus("solo");
      setCards([]);
      return;
    }
    setStatus("connecting");
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const supabase = getSupabase();
    const channel = supabase.channel(`${CHANNEL_BASE}:${code}`, {
      config: { broadcast: { self: false }, presence: { key: me } },
    });
    channelRef.current = channel;
    subscribedRef.current = false;

    const sync = () => {
      const state = channel.presenceState();
      const list: Card[] = [];
      const seen = new Set<string>();
      for (const presences of Object.values(state)) {
        for (const raw of presences as unknown[]) {
          const card = readCard(raw);
          if (card && !seen.has(card.k)) {
            seen.add(card.k);
            list.push(card);
          }
        }
      }
      list.sort((a, b) => a.j - b.j || a.k.localeCompare(b.k));
      setCards(list);
    };

    channel
      .on("presence", { event: "sync" }, sync)
      .on("broadcast", { event: "m" }, ({ payload }) => {
        const p = payload as Record<string, unknown> | undefined;
        if (!p || typeof p.from !== "string" || typeof p.type !== "string") return;
        if (p.from === me || p.type.length > 40) return;
        // 部屋に入っている人からの知らせだけを受け取る
        if (!memberKeysRef.current.has(p.from)) return;
        const direct = typeof p.to === "string";
        if (direct && p.to !== me) return;
        let size = 0;
        try {
          size = JSON.stringify(p.body ?? null).length;
        } catch {
          return;
        }
        if (size > MAX_BODY_CHARS) return;
        const now = Date.now();
        const times = (incomingRef.current.get(p.from) ?? []).filter((t) => now - t < 1000);
        if (times.length >= MAX_INCOMING_PER_SEC) return;
        times.push(now);
        incomingRef.current.set(p.from, times);
        const msg: RoomMessage = { type: p.type, from: p.from, direct, body: p.body ?? null };
        handlersRef.current.forEach((h) => h(msg));
      })
      .subscribe((s) => {
        if (s === "SUBSCRIBED") {
          subscribedRef.current = true;
          setStatus(fullRef.current ? "full" : "open");
          sync();
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || (s === "CLOSED" && subscribedRef.current)) {
          subscribedRef.current = false;
          setStatus("error");
          // 少し待ってから、同じ合言葉・同じ印でつなぎ直す
          if (!retryTimer) retryTimer = setTimeout(() => setAttempt((n) => n + 1), RECONNECT_DELAY_MS);
        }
      });

    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      subscribedRef.current = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
      setCards([]);
      incomingRef.current.clear();
    };
  }, [code, me, attempt]);

  // 色を選んだ人は札を出す。中身（お題・区切り・点数）が変わったら書き直す
  const scoresJson = JSON.stringify(scores);
  useEffect(() => {
    if (!code || !color || fullRef.current) return;
    if (joinedAtRef.current === null) joinedAtRef.current = Date.now();
    pendingCardRef.current = { k: me, c: color, j: joinedAtRef.current, t: topicId, p: phase, s: JSON.parse(scoresJson) };
    const flush = () => {
      trackTimerRef.current = null;
      const ch = channelRef.current;
      const card = pendingCardRef.current;
      if (!ch || !subscribedRef.current || !card || fullRef.current) return;
      pendingCardRef.current = null;
      lastTrackAtRef.current = Date.now();
      void ch.track(card);
    };
    if (trackTimerRef.current) return; // 書き直しの予約がもうある。中身だけ新しくしておけば、その時に届く
    const wait = Math.max(TRACK_DEBOUNCE_MS, lastTrackAtRef.current + TRACK_MIN_INTERVAL_MS - Date.now());
    trackTimerRef.current = setTimeout(flush, wait);
  }, [code, me, color, topicId, phase, scoresJson, status]);

  // 部屋を出る・画面を閉じる時は、書き直しの予約を消す
  useEffect(
    () => () => {
      if (trackTimerRef.current) clearTimeout(trackTimerRef.current);
      trackTimerRef.current = null;
    },
    [code],
  );

  // 上限を超えて入ってしまったら、札を下げて「満員」にする
  useEffect(() => {
    if (!code || !color) return;
    const idx = cards.findIndex((c) => c.k === me);
    if (idx >= ROOM_CAPACITY && !fullRef.current) {
      fullRef.current = true;
      void channelRef.current?.untrack();
      setStatus("full");
    }
  }, [cards, code, color, me]);

  const view = useMemo(() => {
    if (!code) {
      const soloMembers: Member[] = [{ key: me, color: color ?? "#000000", isMe: true, isHost: true, phase }];
      return { members: soloMembers, takenColors: [] as string[], roomTopicId: topicId, scores };
    }
    const inRoom = cards.slice(0, ROOM_CAPACITY);
    const host = inRoom[0] ?? null;
    // 自分の様子と点数は、サーバーから戻ってくる札を待たずに手元の値を使う（戻りが遅れても自分の画面はずれない）
    const members: Member[] = inRoom.map((c) => ({
      key: c.k,
      color: c.c,
      isMe: c.k === me,
      isHost: host?.k === c.k,
      phase: c.k === me ? phase : c.p,
    }));
    // 点数の台帳: その人自身が出した点を先に使い、無ければ部屋を作った人が出した点を使う
    const ledger: Record<string, number> = {};
    for (const c of inRoom) {
      const own = c.s[c.k];
      const fromHost = host?.s[c.k];
      if (c.k === me && typeof scores[me] === "number") ledger[c.k] = scores[me];
      else if (typeof own === "number") ledger[c.k] = own;
      else if (typeof fromHost === "number") ledger[c.k] = fromHost;
    }
    return {
      members,
      takenColors: cards.filter((c) => c.k !== me).map((c) => c.c),
      roomTopicId: host?.t ?? null,
      scores: ledger,
    };
  }, [code, cards, me, color, phase, topicId, scores]);

  useEffect(() => {
    memberKeysRef.current = new Set(view.members.map((m) => m.key));
  }, [view.members]);

  const send = useCallback(
    (to: string | null, type: string, body: unknown) => {
      if (!code) return; // 1人遊びには回す相手がいない
      const ch = channelRef.current;
      if (!ch || !subscribedRef.current || fullRef.current) return;
      const now = Date.now();
      outgoingRef.current = outgoingRef.current.filter((t) => now - t < 1000);
      if (outgoingRef.current.length >= MAX_OUTGOING_PER_SEC) return;
      outgoingRef.current.push(now);
      void ch.send({
        type: "broadcast",
        event: "m",
        payload: { from: me, type, body, ...(to ? { to } : {}) },
      });
    },
    [code, me],
  );

  const sendAll = useCallback((type: string, body: unknown) => send(null, type, body), [send]);
  const sendTo = useCallback((to: string, type: string, body: unknown) => send(to, type, body), [send]);
  const onMessage = useCallback((handler: (m: RoomMessage) => void) => {
    handlersRef.current.add(handler);
    return () => {
      handlersRef.current.delete(handler);
    };
  }, []);

  return { status, ...view, sendAll, sendTo, onMessage };
}
