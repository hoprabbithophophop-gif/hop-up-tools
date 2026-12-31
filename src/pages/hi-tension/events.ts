// スペシャル回（お祝い等）の定義と判定。
//
// 設計方針：スペシャル回の「定義」（色・名前・期間・対象メンバー）はこのフロント静的configが
// 単一の真実源。DBに刻むのは which-event を表す文字列 special_event_key だけ（無料枠でDB読みを
// 増やさないため）。回が頻繁に増えるようになったらDBテーブル化を検討する。
//
// kind: "birthday"=個人企画(各メンバー1回・公平)／"group"=グループ企画(横アリ等・個人を贔屓しない)。

import { SHARE_SITE_ORIGIN } from "@/lib/siteUrl";

const SHARE_URL = `${SHARE_SITE_ORIGIN}/hi-tension`; // 公表までは古い住所（src/lib/siteUrl.ts）

export type SpecialEventKind = "birthday" | "group";

export type SpecialEvent = {
  /** DBの hi_sessions.special_event_key に保存される一意キー。 */
  key: string;
  /** 入口の副題などに出すフル表記。 */
  title: string;
  /** 💗チップ・回リストに出す短い表記。 */
  shortTitle: string;
  /** 設定シート下の「ハート列」に出す、メンカラ寄せの絵文字（💗/💚/🩵）。 */
  heart: string;
  /** この回のテーマカラー（✋/数字/ボタン/EndCardの着色）。 */
  color: string;
  /** 対象メンバーID（data.ts の id）。 */
  targetMemberId: string;
  kind: SpecialEventKind;
  /** 開催期間（JSTオフセット付きISO）。start<=now<end で自動ON（その日の主役表示）。 */
  start: string;
  end: string;
  /** 💗リンクから参加できる最終期限（JSTオフセット付きISO・排他）。省略=ずっと参加可。 */
  joinableUntil?: string;
  /** EndCard上部の祝い文（空なら出さない）。 */
  endCardCongrats: string;
  /** Xシェアの本文（タグ・URL込み。文面はhop指定、勝手に足さない）。 */
  shareText: (count: number) => string;
  /** その回専用の動画（省略=通常の練習動画）。新メンが映る等で差し替える時に指定。 */
  videoId?: string;
  /** 専用動画のトリム開始秒（省略=0）。 */
  videoStart?: number;
  /** 専用動画のトリム終了秒（到達でその回を終了＝EndCard）。 */
  videoEnd?: number;
  /** スペシャル回の入口ボタン文言（省略=既定）。回ごとに変える時に指定。 */
  enterLabel?: string;
};

export const SPECIAL_EVENTS: readonly SpecialEvent[] = [
  {
    key: "nishida_bd_2026",
    title: "西田汐里さんバースデースペシャル",
    shortTitle: "西田汐里さん💗",
    heart: "💗",
    color: "#da1884",
    targetMemberId: "nishida",
    kind: "birthday",
    start: "2026-06-07T00:00:00+09:00",
    end: "2026-06-08T00:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、7/15いっぱいまで参加可。
    joinableUntil: "2026-07-16T00:00:00+09:00",
    endCardCongrats: "西田汐里さん お誕生日おめでとう🎂💗",
    shareText: (count: number) =>
      `西田汐里さん お誕生日おめでとう🎂💗\nハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️\n#ハイテンションPractice\n${SHARE_URL}`,
  },
  {
    key: "otsubo_bd_2026",
    title: "大坪茉乃さんバースデースペシャル",
    shortTitle: "大坪茉乃さん💚",
    heart: "💚",
    color: "#d0df00",
    targetMemberId: "otsubo",
    kind: "birthday",
    start: "2026-06-22T00:00:00+09:00",
    end: "2026-06-23T00:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、7/15いっぱいまで参加可。
    joinableUntil: "2026-07-16T00:00:00+09:00",
    endCardCongrats: "大坪茉乃さん お誕生日おめでとう🎂💚",
    shareText: (count: number) =>
      `大坪茉乃さん お誕生日おめでとう🎂💚\nハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️\n#ハイテンションPractice\n${SHARE_URL}`,
    // 大坪さんは新メンバーで本来のハイ！テンション動画に映らないため、本人が映るハロステ
    // （ハイ！テンション→新メンお披露目）にトリム差し替え。0:55.9〜5:03.1・ループなし・✋自由タップ。
    videoId: "Jp0gynDq-5w",
    videoStart: 55.9,
    videoEnd: 303.1,
    enterLabel: "ウェルカム（ウェルカム！）",
    // 終了後の歓迎クリップ（atBnm5ZZZ8Y の 188〜258秒）は 2026-09-23 に取りやめ。
    // 本編の上に別の動画枠を重ねる形で、YouTube の必須機能の規定（埋め込みの前に frames を置かない）に反するため。
  },
  {
    key: "maeda_bd_2026",
    title: "前田こころさんバースデースペシャル",
    shortTitle: "前田こころさん🩵",
    heart: "🩵",
    color: "#59cbe8",
    targetMemberId: "maeda",
    kind: "birthday",
    start: "2026-06-23T00:00:00+09:00",
    end: "2026-06-24T00:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、7/15いっぱいまで参加可。
    joinableUntil: "2026-07-16T00:00:00+09:00",
    endCardCongrats: "前田こころさん お誕生日おめでとう🎂🩵",
    shareText: (count: number) =>
      `前田こころさん お誕生日おめでとう🎂🩵\nハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️\n#ハイテンションPractice\n${SHARE_URL}`,
    enterLabel: "先頭切って！！！！！",
  },
  {
    key: "eguchi_bd_2026",
    title: "江口紗耶さんバースデースペシャル",
    shortTitle: "江口紗耶さん💛",
    heart: "💛",
    color: "#fdda24",
    targetMemberId: "eguchi",
    kind: "birthday",
    // 誕生日当日(8/1)の公開が遅れたため、日付境界ではなく公開時刻から24時間に設定。
    start: "2026-08-01T23:15:00+09:00",
    end: "2026-08-02T23:15:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、9/15いっぱいまで参加可。
    joinableUntil: "2026-09-16T00:00:00+09:00",
    endCardCongrats: "江口紗耶さん お誕生日おめでとう🎂💛",
    shareText: (count: number) =>
      `江口紗耶さん お誕生日おめでとう🎂💛\nハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️\n#ハイテンションPractice\n${SHARE_URL}`,
    enterLabel: "君ならやれます私がついてる",
  },
  {
    key: "kobayashi_bd_2026",
    title: "小林萌花さんバースデースペシャル",
    shortTitle: "小林萌花さん🍀",
    // ハートの代わりに🍀（緑ハートは大坪さん回で使用済み。🍀はご本人のブログによく登場する）
    heart: "🍀",
    color: "#007749",
    targetMemberId: "kobayashi",
    kind: "birthday",
    start: "2026-08-16T00:00:00+09:00",
    // 公開が当日朝にずれ込んだぶん、主役で迎える期間を翌朝6時まで延長（Hop指示 2026-08-16）
    end: "2026-08-17T06:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、9/15いっぱいまで参加可。
    joinableUntil: "2026-09-16T00:00:00+09:00",
    endCardCongrats: "小林萌花さん お誕生日おめでとう🎂🍀",
    shareText: (count: number) =>
      `小林萌花さん お誕生日おめでとう🎂🍀
ハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️
#ハイテンションPractice
${SHARE_URL}`,
    enterLabel: "音楽の力を信じている人〜？",
  },
  {
    key: "satoyoshi_bd_2026",
    title: "里吉うたのさんバースデースペシャル",
    shortTitle: "里吉うたのさん💙",
    heart: "💙",
    color: "#005eb8",
    targetMemberId: "satoyoshi",
    kind: "birthday",
    start: "2026-09-22T00:00:00+09:00",
    // 公開が当日 0:40 ごろになったぶん、主役で迎える期間を公開から24時間後の翌 1:00 まで延長（Hop指示 2026-09-22）
    end: "2026-09-23T01:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、10/15いっぱいまで参加可。
    joinableUntil: "2026-10-16T00:00:00+09:00",
    endCardCongrats: "里吉うたのさん お誕生日おめでとう🎂💙",
    shareText: (count: number) =>
      `里吉うたのさん お誕生日おめでとう🎂💙\nハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️\n#ハイテンションPractice\n${SHARE_URL}`,
    enterLabel: "テンション高く手を挙げよう",
  },
  {
    key: "okamura_bd_2026",
    title: "岡村美波さんバースデースペシャル",
    shortTitle: "岡村美波さん💓",
    // 💓はご本人が一番よく使う絵文字（Hop 指示 2026-10-20）
    heart: "💓",
    color: "#F57EB6",
    targetMemberId: "okamura",
    kind: "birthday",
    start: "2026-10-20T00:00:00+09:00",
    // 公開が当日の朝になるぶん、主役で迎える期間を翌朝6時まで延ばす（小林さん回と同じ）【仮】
    end: "2026-10-21T06:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、11/15いっぱいまで参加可。
    joinableUntil: "2026-11-16T00:00:00+09:00",
    endCardCongrats: "岡村美波さん お誕生日おめでとう🎂💓",
    shareText: (count: number) =>
      `岡村美波さん お誕生日おめでとう🎂💓\nハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️\n#ハイテンションPractice\n${SHARE_URL}`,
    // 里吉さん回と同じ一言（別のパートで同じ歌詞を歌っているため。Hop 指示 2026-10-20）
    enterLabel: "テンション高く手を挙げよう",
  },
  {
    key: "hirai_bd_2026",
    title: "平井美葉さんバースデースペシャル",
    shortTitle: "平井美葉さん💜",
    // メンバーカラーのパープルに合わせて💜（紫のハートは未使用）【仮】
    heart: "💜",
    // 色はパープル限定（Hop 指示 2026-12-10）。名簿の #582c83。
    color: "#582c83",
    targetMemberId: "hirai",
    kind: "birthday",
    start: "2026-12-11T00:00:00+09:00",
    // 12/12 23:59:59 まで延長（Hop 承認 2026-12-11。12/11 0時〜18時ごろ保存が受付で弾かれていたため、遊び直す時間を作る）。
    // 比べ方は now < end なので、12/13 0:00 と書くと 12/12 23:59:59 までが平井さん回になる。
    end: "2026-12-13T00:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、1/15いっぱいまで参加可。
    joinableUntil: "2027-01-16T00:00:00+09:00",
    endCardCongrats: "平井美葉さん お誕生日おめでとう🎂💜",
    shareText: (count: number) =>
      `平井美葉さん お誕生日おめでとう🎂💜
ハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️
#ハイテンションPractice
${SHARE_URL}`,
    // Hop 指示 2026-12-10。"\n" は折り返してよい所の印（言葉の途中で折らないため。1行に収まる時は空白でつなぐ）。
    enterLabel: "Don't be shy!\n柄じゃないけれど\n人生の主役へ立候補",
  },
  {
    key: "kiyono_bd_2026",
    title: "清野桃々姫さんバースデースペシャル",
    shortTitle: "清野桃々姫さん🧡",
    // メンバーカラーのオレンジに合わせて🧡（オレンジのハートは未使用）【仮】
    heart: "🧡",
    // 名簿（data.ts）の清野さんの色。
    color: "#fc4c02",
    targetMemberId: "kiyono",
    kind: "birthday",
    start: "2026-12-22T00:00:00+09:00",
    end: "2026-12-23T00:00:00+09:00",
    // バースデーメッセージカードの締切（翌月15日）に合わせ、1/15いっぱいまで参加可。
    joinableUntil: "2027-01-16T00:00:00+09:00",
    endCardCongrats: "清野桃々姫さん お誕生日おめでとう🎂🧡",
    shareText: (count: number) =>
      `清野桃々姫さん お誕生日おめでとう🎂🧡
ハイ！テンション✋ practice ver. で ${count}回 手を挙げてお祝いしました🖐️
#ハイテンションPractice
${SHARE_URL}`,
    // Hop 指示 2026-12-12。
    enterLabel: "この場を盛り上げたい！！！！！",
  },
];

export function getEvent(key: string | null | undefined): SpecialEvent | null {
  if (!key) return null;
  return SPECIAL_EVENTS.find((e) => e.key === key) ?? null;
}

/**
 * 設定シート下端の「ハート列」に出す回：開始済み（now>=start）でまだ参加期限内（now<joinableUntil）の回。
 * 開催中の当日の主役も「過ぎた回」も両方含む＝別の回や通常から、今いる回以外（自己除外は呼び出し側）の
 * どの回にもここから入り直せる。配列順（古い順）で返す → 並びは 💗→💚→🩵 になる。
 */
export function getJoinableEvents(now: Date = new Date()): SpecialEvent[] {
  const t = now.getTime();
  return SPECIAL_EVENTS.filter(
    (e) => t >= Date.parse(e.start) && (!e.joinableUntil || t < Date.parse(e.joinableUntil)),
  );
}

// ―― プレビュー（本番に無害・付けた本人のタブだけ効く）――
//   ?special=<key>  → そのスペシャル回を強制ON
//   ?special=off    → 強制OFF（開催中でも素の通常表示を確認）
//   旧 ?nishida / ?nishida=off は当面エイリアスとして残す（既存の共有リンク互換）。
const PREVIEW_KEY = "hi_special_preview"; // sessionStorage: スペシャル回キー
const PREVIEW_OFF = "hi_special_force_off"; // sessionStorage: "1" で強制OFF

type Preview = { key?: string; off?: boolean } | null;

function readPreview(): Preview {
  try {
    const params = new URLSearchParams(window.location.search);
    // 新パラメータ ?special=
    if (params.has("special")) {
      const v = params.get("special");
      if (v === "off" || v === "0" || v === "false") {
        sessionStorage.setItem(PREVIEW_OFF, "1");
        sessionStorage.removeItem(PREVIEW_KEY);
        return { off: true };
      }
      const key = v && getEvent(v) ? v : SPECIAL_EVENTS[0]?.key;
      if (key) {
        sessionStorage.removeItem(PREVIEW_OFF);
        sessionStorage.setItem(PREVIEW_KEY, key);
        return { key };
      }
    }
    // 旧エイリアス ?nishida（=nishida_bd_2026）
    if (params.has("nishida")) {
      const v = params.get("nishida");
      if (v === "off" || v === "0" || v === "false") {
        sessionStorage.setItem(PREVIEW_OFF, "1");
        sessionStorage.removeItem(PREVIEW_KEY);
        return { off: true };
      }
      sessionStorage.removeItem(PREVIEW_OFF);
      sessionStorage.setItem(PREVIEW_KEY, "nishida_bd_2026");
      return { key: "nishida_bd_2026" };
    }
    // URLに無ければ sessionStorage の記憶（遷移後も維持）
    if (sessionStorage.getItem(PREVIEW_OFF) === "1") return { off: true };
    const stored = sessionStorage.getItem(PREVIEW_KEY);
    if (stored && getEvent(stored)) return { key: stored };
  } catch {
    /* SSR/権限なし等は無視 */
  }
  return null;
}

/** プレビュー（?special / ?nishida）が効いているか。効いていれば保存済みの表示選択より優先する。 */
export function hasPreviewOverride(): boolean {
  return readPreview() !== null;
}

/**
 * 今アクティブな（=開催中 or プレビューで強制ONの）スペシャル回キーを返す。
 * 無ければ null（通常練習）。プレビュー > 開催期間 の優先順。
 */
export function getActiveSpecialEventKey(now: Date = new Date()): string | null {
  const preview = readPreview();
  if (preview) {
    if (preview.off) return null;
    if (preview.key) return preview.key;
  }
  const t = now.getTime();
  for (const e of SPECIAL_EVENTS) {
    if (t >= Date.parse(e.start) && t < Date.parse(e.end)) return e.key;
  }
  return null;
}

/** その回が今 💗 から参加できるか（start <= now < joinableUntil）。joinableUntil 省略は無期限。 */
export function isEventKeyJoinable(key: string | null | undefined, now: Date = new Date()): boolean {
  const e = getEvent(key);
  if (!e) return false;
  const t = now.getTime();
  if (t < Date.parse(e.start)) return false;
  if (e.joinableUntil && t >= Date.parse(e.joinableUntil)) return false;
  return true;
}

/** 💗リンクで参加できる回（並びの先頭）のキー。無ければ null（リンクを出さない）。 */
export function getJoinableEventKey(now: Date = new Date()): string | null {
  for (const e of SPECIAL_EVENTS) {
    if (isEventKeyJoinable(e.key, now)) return e.key;
  }
  return null;
}

/** その回が今 💗 から「閲覧」できるか（start <= now）。期限後も閲覧専用で残す。 */
export function isEventKeyViewable(key: string | null | undefined, now: Date = new Date()): boolean {
  const e = getEvent(key);
  if (!e) return false;
  return now.getTime() >= Date.parse(e.start);
}

/** 💗リンクで入れる回（並びの先頭・開始済み）のキー。期限切れでも閲覧専用で入れる。無ければ null。 */
export function getViewableEventKey(now: Date = new Date()): string | null {
  for (const e of SPECIAL_EVENTS) {
    if (isEventKeyViewable(e.key, now)) return e.key;
  }
  return null;
}

// ―― ユーザーの表示選択（どのモードを見ているか）の永続化 ――
// 通常⇔スペシャル回を自由に行き来でき、リロード後も最後の選択を覚える。
const CHOICE_KEY = "hi_special_choice"; // localStorage: スペシャル回キー or "none"

/** 保存済みの表示選択。undefined=未設定 / null=通常を明示選択 / string=回キー。 */
export function readStoredChoice(): string | null | undefined {
  try {
    const v = localStorage.getItem(CHOICE_KEY);
    if (v === null) return undefined; // 未設定
    if (v === "none") return null;    // 通常を明示
    if (getEvent(v)) return v;        // 回キー
  } catch {
    /* 権限なし等は無視 */
  }
  return undefined;
}

export function writeSpecialChoice(key: string | null): void {
  try {
    localStorage.setItem(CHOICE_KEY, key ?? "none");
  } catch {
    /* 権限なし等は無視 */
  }
}
