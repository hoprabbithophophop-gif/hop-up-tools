import type { CSSProperties } from "react";
import type { HiSettings, HiCrowdLevel } from "../storage";
import { DEFAULT_HI_SETTINGS, LIGHT_HI_SETTINGS } from "../storage";
import type { PracticeVideo } from "../data";
import type { SpecialEvent } from "../events";

interface Props {
  settings: HiSettings;
  onChange: (next: HiSettings) => void;
  onClose: () => void;
  /** 練習できる映像。2本以上で映像切替を出す。 */
  videos?: readonly PracticeVideo[];
  videoId?: string;
  onSelectVideo?: (id: string) => void;
  /** スペシャル回（お祝い等）。色・文言の参照用。 */
  events?: readonly SpecialEvent[];
  /** 設定シート下の「ハート列」に出す回（誕生日が過ぎてまだ参加可・配列順で💗→💚→🩵）。 */
  heartRowEvents?: readonly SpecialEvent[];
  /** 今表示中の回キー（null=通常練習）。 */
  selectedEventKey?: string | null;
  /** 表示する回を選ぶ（null=通常練習に戻す）。 */
  onSelectEvent?: (key: string | null) => void;
  /** 動画の矩形の下端。画面の上からのpxで渡すと、シートを動画より下に寄せて動画に重ならないようにする（灰toダイヤモンドのDiamondSettingsSheetと同じ考え方）。渡さない時は今までどおり画面中央。 */
  avoidBottom?: number;
}

// セグメント選択の1択肢。選択中は黒地・白字、未選択は薄いグレー（入口/EndCardのボタン語彙に合わせる）。
function Segment<T extends string>({
  options,
  value,
  onSelect,
}: {
  options: { v: T; label: string }[];
  value: T;
  onSelect: (v: T) => void;
}) {
  return (
    <div style={{ display: "flex", gap: "0.4rem", width: "100%" }}>
      {options.map((o) => {
        const active = o.v === value;
        return (
          <button
            key={o.v}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(o.v)}
            style={{
              flex: 1,
              padding: "0.6rem 0.3rem",
              border: "none",
              background: active ? "#000" : "#eceef0",
              color: active ? "#fff" : "#474747",
              fontSize: "0.8125rem",
              fontWeight: 700,
              letterSpacing: "0.02em",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const rowLabelStyle: CSSProperties = {
  fontSize: "0.8125rem",
  fontWeight: 700,
  color: "#191c1d",
  margin: "0 0 0.45rem",
};
const rowHintStyle: CSSProperties = {
  fontSize: "0.6875rem",
  fontWeight: 500,
  color: "#777",
  margin: "0.35rem 0 0",
  lineHeight: 1.4,
};
const dividerStyle: CSSProperties = {
  height: 1,
  background: "#e3e6e8",
  margin: "0.1rem 0",
};
const heartBtnStyle: CSSProperties = {
  background: "none",
  border: "none",
  cursor: "pointer",
  fontSize: "1.5rem",
  lineHeight: 1,
  padding: "0.1rem 0.35rem",
  opacity: 0.9,
};

/**
 * 設定シート（ユーザー任意のopt-in）。入口の歯車から開く。
 * 上段＝モード切替（練習映像 / スペシャル回）、下段＝表示設定（プリセット＋詳細3項目）。
 * 既定（標準）は今までの見え方そのまま。設定は localStorage に保存される（呼び出し側で永続化）。
 */
export default function SettingsSheet({
  settings,
  onChange,
  onClose,
  videos = [],
  videoId,
  onSelectVideo,
  events = [],
  heartRowEvents = [],
  selectedEventKey = null,
  onSelectEvent,
  avoidBottom,
}: Props) {
  const set = (patch: Partial<HiSettings>) => onChange({ ...settings, ...patch });
  const isLight =
    settings.crowd === LIGHT_HI_SETTINGS.crowd &&
    settings.heatmap === LIGHT_HI_SETTINGS.heatmap &&
    settings.reduceMotion === LIGHT_HI_SETTINGS.reduceMotion;
  const isDefault =
    settings.crowd === DEFAULT_HI_SETTINGS.crowd &&
    settings.heatmap === DEFAULT_HI_SETTINGS.heatmap &&
    settings.reduceMotion === DEFAULT_HI_SETTINGS.reduceMotion;

  // スペシャル回：今その回中か／下端のハート列を出すか。
  const isSpecial = selectedEventKey != null && events.some((e) => e.key === selectedEventKey);
  const showHeartRow = onSelectEvent != null && (heartRowEvents.length > 0 || isSpecial);
  const showVideo = videos.length > 1 && onSelectVideo != null && videoId != null && !isSpecial;
  // 動画の下端が分かっている時は、画面ぜんぶを受ける外側もそこから下だけにする。透明でも動画の矩形に
  // 重なっていると指のタップを先に取ってしまい、動画の操作を塞ぐ（YouTube埋め込みの規約）ため。
  // 暗い幕も、動画の外まで含めて色を付けない（灰toダイヤモンドのDiamondSettingsSheetと同じ扱い）。
  const dockBottom = avoidBottom != null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="設定"
      onClick={onClose}
      style={{
        position: "fixed",
        ...(dockBottom ? { top: avoidBottom, left: 0, right: 0, bottom: 0 } : { inset: 0 }),
        zIndex: 200, // 入口(select)ラッパーの zIndex:100 より前面に出す（裏に隠れて開かないのを防ぐ）
        background: dockBottom ? "transparent" : "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: dockBottom ? "flex-end" : "center",
        justifyContent: "center",
        padding: dockBottom ? "0 1.2rem" : "1.2rem",
        animation: "hi-tension-fade-in 160ms ease-out",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 340,
          maxHeight: dockBottom ? `calc(100dvh - ${avoidBottom}px - 8px)` : "88dvh",
          overflowY: "auto",
          background: "#f8f9fa",
          color: "#191c1d",
          padding: "1.3rem 1.3rem 1.1rem",
          fontFamily: "Inter, 'Noto Sans JP', sans-serif",
          display: "flex",
          flexDirection: "column",
          gap: "1.15rem",
        }}
      >
        {/* ヘッダー */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0, letterSpacing: "0.02em" }}>
            設定
          </h2>
          <button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              fontSize: "1.1rem",
              lineHeight: 1,
              color: "#777",
              cursor: "pointer",
              padding: "0.2rem",
            }}
          >
            ✕
          </button>
        </div>

        {/* 練習する映像（2本以上のとき） */}
        {showVideo && (
          <div>
            <p style={rowLabelStyle}>映像</p>
            <Segment<string>
              options={videos.map((v) => ({ v: v.id, label: v.label }))}
              value={videoId}
              onSelect={onSelectVideo}
            />
          </div>
        )}

        {showVideo && <div style={dividerStyle} />}

        {/* プリセット */}
        <div>
          <div style={{ display: "flex", gap: "0.4rem" }}>
            <button
              type="button"
              aria-pressed={isLight}
              onClick={() => onChange({ ...LIGHT_HI_SETTINGS })}
              style={{
                flex: 1,
                padding: "0.7rem 0.3rem",
                border: "none",
                background: isLight ? "#000" : "#eceef0",
                color: isLight ? "#fff" : "#191c1d",
                fontSize: "0.8125rem",
                fontWeight: 700,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              かるくする
            </button>
            <button
              type="button"
              aria-pressed={isDefault}
              onClick={() => onChange({ ...DEFAULT_HI_SETTINGS })}
              style={{
                flex: 1,
                padding: "0.7rem 0.3rem",
                border: "none",
                background: isDefault ? "#000" : "#eceef0",
                color: isDefault ? "#fff" : "#191c1d",
                fontSize: "0.8125rem",
                fontWeight: 700,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              標準
            </button>
          </div>
          <p style={rowHintStyle}>重い端末は「かるくする」だけでOK。下で個別に調整もできる。</p>
        </div>

        {/* 群衆の✋ */}
        <div>
          <p style={rowLabelStyle}>群衆の✋</p>
          <Segment<HiCrowdLevel>
            options={[
              { v: "full", label: "満員" },
              { v: "light", label: "控えめ" },
              { v: "self", label: "自分だけ" },
            ]}
            value={settings.crowd}
            onSelect={(v) => set({ crowd: v })}
          />
          <p style={rowHintStyle}>
            {settings.crowd === "self"
              ? "みんなの✋を出さず、自分だけでイメトレ。"
              : settings.crowd === "light"
                ? "✋を控えめにして軽く。"
                : "みんなの✋を満員で表示。"}
          </p>
        </div>

        {/* 盛り上がりタイムライン */}
        <div>
          <p style={rowLabelStyle}>盛り上がりタイムライン</p>
          <Segment<"on" | "off">
            options={[
              { v: "on", label: "表示" },
              { v: "off", label: "非表示" },
            ]}
            value={settings.heatmap ? "on" : "off"}
            onSelect={(v) => set({ heatmap: v === "on" })}
          />
        </div>

        {/* 動き */}
        <div>
          <p style={rowLabelStyle}>動き</p>
          <Segment<"normal" | "reduce">
            options={[
              { v: "normal", label: "通常" },
              { v: "reduce", label: "減らす" },
            ]}
            value={settings.reduceMotion ? "reduce" : "normal"}
            onSelect={(v) => set({ reduceMotion: v === "reduce" })}
          />
          <p style={rowHintStyle}>✋の跳ねる動きを抑える（軽量・酔い対策）。</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          style={{
            width: "100%",
            padding: "0.85rem",
            border: "none",
            background: "#000",
            color: "#fff",
            fontSize: "0.875rem",
            fontWeight: 700,
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            cursor: "pointer",
            fontFamily: "inherit",
            marginTop: "0.2rem",
          }}
        >
          閉じる
        </button>

        {/* 遊んでいる途中で押しても曲が止まらないよう、別のタブで開く */}
        <a href="/rules/hi-tension" target="_blank" rel="noopener" style={{ alignSelf: "center", padding: "0.4rem", color: "#777", fontSize: "0.6875rem", textUnderlineOffset: "0.2rem" }}>
          使い方の決まりと守ってほしいこと
        </a>

        {showHeartRow && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
            {/* 過ぎた誕生日の回（まだ参加可）に入る。並びは💗→💚→🩵。点灯はしない（絵文字だと分かりにくいため）。
                今いる回は出さない（自分のいる部屋への入口は見せない）＝戻るのは端の✋の役目。 */}
            {heartRowEvents.filter((e) => e.key !== selectedEventKey).map((e) => (
              <button
                key={e.key}
                type="button"
                aria-label={`${e.title}を見る`}
                onClick={() => onSelectEvent!(e.key)}
                style={heartBtnStyle}
              >
                {e.heart}
              </button>
            ))}
            {/* スペシャル回の中にいる時だけ、列の端に通常へ戻る✋。 */}
            {isSpecial && (
              <button
                type="button"
                aria-label="通常モードに戻る"
                onClick={() => onSelectEvent!(null)}
                style={heartBtnStyle}
              >
                ✋
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
