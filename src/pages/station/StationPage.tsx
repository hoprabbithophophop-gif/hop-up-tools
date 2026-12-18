// トップページ「架空の駅」。
// 前側（改札の中）: 路線と電車・吊り下げた発車案内・改札の左の案内端末・駅員うさぎ
// 後ろ側（改札の外）: 店6軒と掲示板・駅員うさぎ
// 軸と決まりは docs/station-top/concept.md、完成の判定は docs/station-top/definition-of-done.md、決めたことは docs/station-top/decisions.md
import { useCallback, useEffect, useMemo, useRef, useState, Fragment } from "react";
import { Link, useLocation } from "react-router-dom";
import ContactModal from "@/components/ContactModal";
import { usePageReady } from "@/lib/pageReady";
import { Barrier, Gate, Kiosk, ShopFront } from "./art";
import { DISCLAIMER_LONG, GUIDE_BACK, GUIDE_FRONT, SHOPS, SITE, UI, type GuideLine } from "./copy";
import {
  GROUP_ORDER,
  activeMembersOf,
  fcHasName,
  fcInGroup,
  fcUnclaimed,
  loadStation,
  videoHasName,
  videoInGroup,
  videoUnclaimed,
  type FcItem,
  type Member,
  type StationData,
  type VideoItem,
} from "./data";
import { Board, ConstructionHome, CopyText, FullList, KioskPicker, RabbitLane, Sheet, TrainHome, type LineKey } from "./parts";
import {
  FIRST_LOOKBACK_MS,
  readOshi,
  readSeen,
  tabKeyAll,
  tabKeyGroup,
  tabKeyMember,
  writeOshi,
  writeSeen,
  type Oshi,
} from "./storage";
import "./station.css";

const CONTACT_HASH = "#contact";
const TURN_MS = 640;

interface Tab {
  key: string;
  label: string;
  kind: "all" | "group" | "member";
  group?: string;
  name?: string;
  color?: string | null;
}

type SheetState = { type: "list"; line: LineKey } | { type: "kiosk" } | { type: "about-data" } | null;

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const f = () => setOn(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [query]);
  return on;
}

// グループの色は名簿に無いので、ほかの画面と同じ色を使う（src/data/groups.ts と同じ値）
const GROUP_COLOR: Record<string, string> = {
  "モーニング娘。": "#E5457D",
  アンジュルム: "#FF85AD",
  "Juice=Juice": "#FF9900",
  つばきファクトリー: "#787FDC",
  BEYOOOOONDS: "#ba3cb8",
  "OCHA NORMA": "#41b06c",
  ロージークロニクル: "#bf3b3b",
  ハロプロ研修生: "#33D6AD",
};

export default function StationPage() {
  useEffect(() => {
    document.title = "hop-up-tools";
  }, []);
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const wide = useMedia("(min-width: 900px)");
  const rows = wide ? 6 : 3;

  // ─── 情報 ───
  const [data, setData] = useState<StationData | null>(null);
  useEffect(() => {
    let alive = true;
    loadStation().then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, []);
  const status: "loading" | "ok" = data ? "ok" : "loading";
  const partStatus = (ok: boolean | undefined): "loading" | "ok" | "error" => (!data ? "loading" : ok ? "ok" : "error");
  const fcStatus = partStatus(data?.fc.ok);
  const ytStatus = partStatus(data?.videos.ok);
  usePageReady(status !== "loading");

  // 開いている間に締切を過ぎた物は、その場で消す（1分ごとに見直す）
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const members = useMemo(() => (data?.members.ok ? data.members.value : []), [data]);
  const fcAll = useMemo(() => (data?.fc.ok ? data.fc.value : []).filter((f) => f.deadlineAt > now), [data, now]);
  const videosAll = useMemo(() => (data?.videos.ok ? data.videos.value : []), [data]);

  // ─── 推しメン（端末の中だけに覚える） ───
  const [oshiRaw, setOshiRaw] = useState<Oshi | null>(() => readOshi());
  // 在籍中の名簿にいない子（卒業した・名前が変わった）は、選んでいない人と同じ見え方にする（覚えた中身は消さない）
  const oshi = useMemo(() => {
    if (!oshiRaw || !data) return null;
    return members.some((m) => m.active && m.group === oshiRaw.group && m.name === oshiRaw.name) ? oshiRaw : null;
  }, [oshiRaw, data, members]);

  const groups = useMemo(
    () =>
      GROUP_ORDER.filter((g) => members.some((m) => m.group === g && m.active)).map((g) => ({ name: g, color: GROUP_COLOR[g] ?? "#a99be6" })),
    [members],
  );

  // ─── タブ ───
  const tabs: Tab[] = useMemo(() => {
    if (!oshi) return [{ key: tabKeyAll, label: UI.groupAll, kind: "all" }];
    const act = activeMembersOf(members, oshi.group);
    const me = act.find((m) => m.name === oshi.name);
    const others = act.filter((m) => m.name !== oshi.name);
    return [
      { key: tabKeyGroup(oshi.group), label: UI.groupAll, kind: "group", group: oshi.group, color: GROUP_COLOR[oshi.group] },
      ...(me ? [{ key: tabKeyMember(me.group, me.name), label: me.name, kind: "member" as const, group: me.group, name: me.name, color: me.color }] : []),
      ...others.map((m) => ({ key: tabKeyMember(m.group, m.name), label: m.name, kind: "member" as const, group: m.group, name: m.name, color: m.color })),
    ];
  }, [oshi, members]);

  const defaultTab = oshi ? tabKeyMember(oshi.group, oshi.name) : tabKeyAll;
  const [tabKey, setTabKey] = useState<string>(defaultTab);
  useEffect(() => setTabKey(defaultTab), [defaultTab]);
  // 選んだ直後・情報が届いた直後は tabKey がまだ前の値のことがある。その時は推しメンのタブ（無ければ1枚目）に倒す。
  // グループ全体に倒すと、開いていないのにグループ全体の「見た時刻」が書き換わり、バッジが付かなくなる
  const tab = tabs.find((t) => t.key === tabKey) ?? tabs.find((t) => t.key === defaultTab) ?? tabs[0];

  const groupAllMembers = useCallback((g: string) => members.filter((m) => m.group === g), [members]);
  const itemsFor = useCallback(
    (t: Tab): { fc: FcItem[]; videos: VideoItem[] } => {
      if (t.kind === "all") return { fc: fcAll, videos: videosAll };
      if (t.kind === "group" && t.group) {
        const gm = groupAllMembers(t.group);
        return {
          fc: fcAll.filter((f) => fcInGroup(f, t.group!, gm) || fcUnclaimed(f, members)),
          videos: videosAll.filter((v) => videoInGroup(v, t.group!, gm) || videoUnclaimed(v, members)),
        };
      }
      const name = t.name ?? "";
      return { fc: fcAll.filter((f) => fcHasName(f, name)), videos: videosAll.filter((v) => videoHasName(v, name)) };
    },
    [fcAll, videosAll, groupAllMembers, members],
  );
  const perTab = useMemo(() => new Map(tabs.map((t) => [t.key, itemsFor(t)])), [tabs, itemsFor]);
  const cur = perTab.get(tab.key) ?? { fc: [], videos: [] };

  // ─── 見たかどうか（端末の中だけ） ───
  const [seen, setSeen] = useState<Record<string, number>>(() => readSeen());
  // この画面を開いている間の「前に見た時刻」。開いたタブのバッジは消えるが、電車と新着の印はこの時刻で決める
  const prevSeen = useRef<Record<string, number>>({});
  const [, force] = useState(0);
  useEffect(() => {
    if (status !== "ok") return;
    const k = tab.key;
    if (prevSeen.current[k] === undefined) {
      prevSeen.current[k] = seen[k] ?? Date.now() - FIRST_LOOKBACK_MS;
      force((n) => n + 1);
    }
    const next = { ...seen, [k]: Date.now() };
    setSeen(next);
    writeSeen(next);
    // seen は書き込むたびに変わるので、タブが変わった時だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.key, status]);
  const newSince = prevSeen.current[tab.key] ?? Date.now() - FIRST_LOOKBACK_MS;

  const badgeOf = (t: Tab): boolean => {
    if (t.key === tab.key) return false;
    const since = seen[t.key] ?? now - FIRST_LOOKBACK_MS;
    const it = perTab.get(t.key);
    return !!it && (it.fc.some((f) => f.enteredAt > since) || it.videos.some((v) => v.enteredAt > since));
  };
  const fcArrived = fcStatus === "ok" && cur.fc.some((f) => f.enteredAt > newSince);
  const ytArrived = ytStatus === "ok" && cur.videos.some((v) => v.enteredAt > newSince);

  // ─── 前と後ろ ───
  const [side, setSide] = useState<"front" | "back">("front");
  const [turning, setTurning] = useState<null | { to: "front" | "back"; dir: "left" | "right" }>(null);
  const frontRabbit = useRef<HTMLButtonElement>(null);
  const backRabbit = useRef<HTMLButtonElement>(null);
  const turnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const turn = useCallback(
    (to?: "front" | "back", opts?: { dir?: "left" | "right"; then?: () => void }) => {
      const target = to ?? (side === "front" ? "back" : "front");
      if (turning) return;
      if (target === side) {
        opts?.then?.();
        return;
      }
      const hadFocus = document.activeElement instanceof HTMLElement && !!document.activeElement.closest(".st-face");
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      const finish = () => {
        setSide(target);
        setTurning(null);
        requestAnimationFrame(() => {
          if (hadFocus) (target === "back" ? backRabbit : frontRabbit).current?.focus({ preventScroll: true });
          opts?.then?.();
        });
      };
      if (reduced) {
        finish();
        return;
      }
      setTurning({ to: target, dir: opts?.dir ?? (target === "back" ? "left" : "right") });
      turnTimer.current = setTimeout(finish, TURN_MS);
    },
    [side, turning, reduced],
  );
  useEffect(() => () => {
    if (turnTimer.current) clearTimeout(turnTimer.current);
  }, []);

  // 画面を横に払うと振り向く（指でもマウスでも）。横に送れる所（名前タブ）・窓・端から始めた払いは数えない
  const swipe = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const overlayOpen = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    const el = e.target as HTMLElement;
    if (overlayOpen.current || e.button !== 0 || el.closest("[data-noswipe]")) return;
    if (e.clientX < 24 || e.clientX > window.innerWidth - 24) return;
    swipe.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  };
  const swiped = useRef(false);
  const onPointerUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    // パソコンで文字をなぞって選んだ時は振り向かない
    const selecting = (window.getSelection()?.toString() ?? "").length > 0;
    if (!selecting && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && performance.now() - s.t < 800) {
      swiped.current = true;
      turn(undefined, { dir: dx < 0 ? "left" : "right" });
    }
  };
  // 払った後に指を離した所のリンクが開かないようにする
  const onClickCapture = (e: React.MouseEvent) => {
    if (swiped.current) {
      swiped.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  };
  // トラックパッドの横の払い
  const wheelAcc = useRef({ v: 0, t: 0 });
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (overlayOpen.current || (e.target as HTMLElement | null)?.closest?.("[data-noswipe]")) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.5) return;
      const a = wheelAcc.current;
      const t = performance.now();
      if (t - a.t > 300) a.v = 0;
      a.t = t;
      a.v += e.deltaX;
      if (Math.abs(a.v) > 160) {
        a.v = -1e6 * Math.sign(a.v); // 1回の払いで2度振り向かない
        turn(undefined, { dir: e.deltaX > 0 ? "left" : "right" });
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [turn]);

  // ─── 窓 ───
  const [sheet, setSheet] = useState<SheetState>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const overlayOpenNow = !!sheet || contactOpen;
  overlayOpen.current = overlayOpenNow;
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === CONTACT_HASH) setContactOpen(true);
  }, [hash]);
  const closeContact = () => {
    setContactOpen(false);
    if (window.location.hash === CONTACT_HASH) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  };

  // 窓は戻るボタンでも閉じられるよう、閉じる時は履歴を1つ戻す（窓の中の選ぶ操作で閉じる時も同じ道を通る）
  const sheetCloser = useRef<(() => void) | null>(null);
  const closeSheet = () => (sheetCloser.current ? sheetCloser.current() : setSheet(null));
  const pickOshi = (m: Member) => {
    const o = { group: m.group, name: m.name };
    setOshiRaw(o);
    writeOshi(o);
    closeSheet();
  };
  const clearOshi = () => {
    setOshiRaw(null);
    writeOshi(null);
    closeSheet();
  };

  const scrollToId = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    const focusable = el.querySelector<HTMLElement>("button, a");
    focusable?.focus({ preventScroll: true });
  };

  const onGuide = (g: GuideLine) => {
    switch (g.to) {
      case "kiosk":
        setSheet({ type: "kiosk" });
        break;
      case "board-fc":
        scrollToId(fcArrived || !ytArrived ? "board-fc" : "board-youtube");
        break;
      case "board-youtube":
        scrollToId("board-youtube");
        break;
      case "turn":
        turn("back");
        break;
      case "bulletin":
        turn("back", { then: () => scrollToId("bulletin") });
        break;
      case "shops":
        scrollToId("shops");
        break;
      case "front":
        turn("front");
        break;
    }
  };

  const frontLines: GuideLine[] = useMemo(() => {
    const L = GUIDE_FRONT;
    if (!oshi) return [L.kiosk, L.fc, L.turn, ...(ytArrived ? [L.youtube] : []), L.bulletin];
    // 新しい電車の台詞は、電車が来ている方の発車案内へ案内する（FCが来ていなければ YouTube へ）
    const newTrain = { ...L.newTrain, to: fcArrived ? "board-fc" : "board-youtube" } as GuideLine;
    return [...(fcArrived || ytArrived ? [newTrain] : []), L.fc, ...(ytArrived ? [L.youtube] : []), L.kioskChange, L.turn, L.bulletin];
  }, [oshi, fcArrived, ytArrived]);
  const backLines: GuideLine[] = useMemo(() => [GUIDE_BACK.shops, GUIDE_BACK.bulletin, GUIDE_BACK.back], []);

  const emptyText = tab.kind === "member" && tab.name ? UI.boardEmptyMember(tab.name) : UI.boardEmpty;
  const showFront = side === "front" || !!turning;
  const showBack = side === "back" || !!turning;
  const faceClass = (f: "front" | "back") => {
    if (!turning) return "";
    const dir = turning.dir;
    return f === turning.to ? ` is-in from-${dir === "left" ? "right" : "left"}` : ` is-out to-${dir}`;
  };

  return (
    <div className="station station-art" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => (swipe.current = null)} onClickCapture={onClickCapture} onDragStart={(e) => e.preventDefault()}>
      <div className={`st-stage${turning ? " is-turning" : ""}`}>
        {/* ───────── 前側（改札の中） ───────── */}
        <section className={`st-face st-front${faceClass("front")}`} hidden={!showFront} inert={(side !== "front" && !turning) || overlayOpenNow ? true : undefined} aria-label="改札の中">
          <header className="st-head">
            <h1 className="st-site">
              <CopyText c={SITE.name} />
            </h1>
            <p className="st-tagline">
              <CopyText c={SITE.tagline} />
            </p>
          </header>

          <div className="st-concourse">
            <RabbitLane
              lines={frontLines}
              onGo={onGuide}
              onTurn={() => turn("back")}
              turnLabel={UI.turnBack}
              reduced={reduced}
              active={side === "front" && !turning}
              rabbitRef={frontRabbit}
              aside={
                <button
                  type="button"
                  className={`st-kioskbtn${oshi ? " is-set" : ""}`}
                  onClick={() => setSheet({ type: "kiosk" })}
                  disabled={status === "loading" || groups.length === 0}
                >
                  <span className="st-kiosk-art" aria-hidden="true">
                    <Kiosk glow={!oshi} />
                  </span>
                  <span className="st-kiosk-label">{UI.kioskLabel}</span>
                  <span className="st-kiosk-state">{oshi ? oshi.name : UI.kioskOpen}</span>
                </button>
              }
            >
              <span className="st-gatebox" aria-hidden="true">
                <Gate />
              </span>
            </RabbitLane>
          </div>

          {oshi && (
            <nav className="st-tabs-wrap" aria-label={UI.tabsLabel} data-noswipe>
              <div className="st-tabs" role="tablist">
                {tabs.map((t) => {
                  const on = t.key === tab.key;
                  const badge = badgeOf(t);
                  return (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      className={`st-tab${on ? " is-on" : ""}${t.kind === "group" ? " is-group" : ""}`}
                      onClick={() => setTabKey(t.key)}
                      style={t.color ? { ["--tab-c" as string]: t.color } : undefined}
                    >
                      {t.kind === "member" && <span className="st-dot" aria-hidden="true" style={{ background: t.color ?? "var(--st-lav)" }} />}
                      {t.label}
                      {badge && (
                        <span className="st-badge">
                          <span className="st-visually-hidden">{UI.badgeLabel}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}

          <div className="st-platforms">
            <TrainHome to="/fc-ticket" name={UI.boardFc} goLabel={UI.homeFc} color="var(--st-mint)" colorDark="var(--st-mint-d)" arrived={fcArrived} reduced={reduced} />
            <Board
              id="board-fc"
              line="fc"
              title={UI.boardFc}
              fc={cur.fc}
              rows={rows}
              now={now}
              newSince={newSince}
              status={fcStatus}
              emptyText={emptyText}
              onOpenAll={() => setSheet({ type: "list", line: "fc" })}
            />
            <TrainHome to="/youtube" name={UI.boardYoutube} goLabel={UI.homeYoutube} color="var(--st-peach)" colorDark="var(--st-peach-d)" arrived={ytArrived} reduced={reduced} />
            <Board
              id="board-youtube"
              line="youtube"
              title={UI.boardYoutube}
              videos={cur.videos}
              rows={rows}
              now={now}
              newSince={newSince}
              status={ytStatus}
              emptyText={emptyText}
              onOpenAll={() => setSheet({ type: "list", line: "youtube" })}
            />
            <div className="st-cons-grid">
              <ConstructionHome label={UI.lines.tv}>
                <Barrier />
              </ConstructionHome>
              <ConstructionHome label={UI.lines.radio}>
                <Barrier />
              </ConstructionHome>
              <ConstructionHome label={UI.lines.magazine}>
                <Barrier />
              </ConstructionHome>
              <ConstructionHome label={UI.lines.ameblo}>
                <Barrier />
              </ConstructionHome>
            </div>
          </div>
        </section>

        {/* ───────── 後ろ側（改札の外） ───────── */}
        <section className={`st-face st-back${faceClass("back")}`} hidden={!showBack} inert={(side !== "back" && !turning) || overlayOpenNow ? true : undefined} aria-label="改札の外">
          <div className="st-concourse is-back">
            <RabbitLane lines={backLines} onGo={onGuide} onTurn={() => turn("front")} turnLabel={UI.turnFront} reduced={reduced} active={side === "back" && !turning} rabbitRef={backRabbit} />
          </div>

          <section className="st-shops" id="shops" aria-labelledby="st-shops-h">
            <h2 className="st-h2" id="st-shops-h">
              {UI.shopsTitle}
            </h2>
            <ul className="st-shop-grid">
              {SHOPS.map((s) => {
                const inner = (
                  <>
                    <span className="st-shop-front">
                      <span className="st-shop-art" aria-hidden="true">
                        <ShopFront color={s.color} colorDark={s.colorDark} />
                      </span>
                      <span className="st-shop-name">
                        <span className="st-shop-name-text">
                          {(s.nameParts ?? [s.name]).map((part, i) => (
                            <Fragment key={i}>
                              {i > 0 && <wbr />}
                              {part}
                            </Fragment>
                          ))}
                        </span>
                      </span>
                    </span>
                    <CopyText c={s.line} className="st-shop-line" />
                  </>
                );
                return (
                  <li key={s.key} style={{ ["--shop" as string]: s.color, ["--shop-d" as string]: s.colorDark }}>
                    {s.external ? (
                      <a className="st-shopcard" href={s.to} aria-label={s.fullName ? `${s.fullName}（${s.name}）` : undefined}>
                        {inner}
                      </a>
                    ) : (
                      <Link className="st-shopcard" to={s.to}>
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="st-bulletin" id="bulletin" aria-labelledby="st-bulletin-h">
            <h2 className="st-h2" id="st-bulletin-h">
              {UI.bulletinTitle}
            </h2>
            <ul className="st-cork">
              <li>
                <Link className="st-paper" to="/news/2026-09-11-play-count">
                  {UI.bulletinNotice}
                </Link>
              </li>
              <li>
                <Link className="st-paper" to="/news">
                  {UI.bulletinNews}
                </Link>
              </li>
              <li>
                <button type="button" className="st-paper is-long" onClick={() => setSheet({ type: "about-data" })}>
                  <CopyText c={DISCLAIMER_LONG.title} />
                </button>
              </li>
              <li>
                <Link className="st-paper" to="/terms">
                  {UI.bulletinTerms}
                </Link>
              </li>
              <li>
                <Link className="st-paper" to="/privacy">
                  {UI.bulletinPrivacy}
                </Link>
              </li>
              <li>
                <button type="button" className="st-paper" onClick={() => setContactOpen(true)}>
                  {UI.bulletinContact}
                </button>
              </li>
              <li>
                <div className="st-paper is-blank" aria-label={`${UI.bulletinHave}（${UI.bulletinHaveSoon}）`}>
                  <span>{UI.bulletinHave}</span>
                  <span className="st-paper-soon">{UI.bulletinHaveSoon}</span>
                </div>
              </li>
            </ul>
            <p className="st-unofficial">{UI.unofficial}</p>
          </section>
        </section>
      </div>

      {sheet?.type === "list" && (
        <Sheet title={sheet.line === "fc" ? UI.boardFc : UI.boardYoutube} labelId="st-sheet-list" onClose={() => setSheet(null)} closerRef={sheetCloser}>
          {tab.kind !== "all" && <p className="st-sheet-sub">{tab.kind === "group" ? `${tab.group} ${UI.groupAll}` : tab.label}</p>}
          <FullList line={sheet.line} fc={cur.fc} videos={cur.videos} now={now} newSince={newSince} />
        </Sheet>
      )}
      {sheet?.type === "kiosk" && (
        <Sheet title={UI.kioskTitle} labelId="st-sheet-kiosk" onClose={() => setSheet(null)} closerRef={sheetCloser}>
          <KioskPicker groups={groups} membersOf={(g) => activeMembersOf(members, g)} current={oshi} onPick={pickOshi} onClear={clearOshi} />
        </Sheet>
      )}
      {sheet?.type === "about-data" && (
        <Sheet title={<CopyText c={DISCLAIMER_LONG.title} />} labelId="st-sheet-about" onClose={() => setSheet(null)} closerRef={sheetCloser}>
          <div className="st-about">
            {DISCLAIMER_LONG.body.map((p, i) => (
              <p key={i}>
                <CopyText c={p} />
              </p>
            ))}
          </div>
        </Sheet>
      )}
      {contactOpen && <ContactModal onClose={closeContact} />}
    </div>
  );
}
