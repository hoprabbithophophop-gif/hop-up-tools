// 駅のトップページの文言の置き場（ここ1か所だけ）。
//
// Hop が決める4種類（うさぎの台詞・サイトの名前と一言・店の一言・間違いがあり得る断り）は、
// 確認用の画面で Hop が見て直すまで「仮」。kari: true の物は、画面に「仮」の札を付けて出す。
// 直す時は文を書き換えて kari を false にする（または消す）。
// それ以外（ボタンの名前・読み上げの名前・建設中などの状態の言葉）は作る側が決めた物。

export interface Copy {
  text: string;
  kari?: boolean;
}

const kari = (text: string): Copy => ({ text, kari: true });

/** サイトの名前と一言（前側の一番上） */
export const SITE = {
  name: kari("HOP-UP TOOLS"),
  tagline: kari("ハロー！プロジェクトの新しい情報が、電車で届きます"),
};

/** 間違いがあり得る断り（全部を出した画面の下の1行） */
export const DISCLAIMER_SHORT = kari("機械で集めた情報なので、間違いや抜けがあるかもしれません。最新の情報は公式のページで確かめてください。");

/** 掲示板の「機械で集めた情報について」の貼り紙（詳しい説明）。アメブロを止めている間は、アメブロの事を書かない */
export const DISCLAIMER_LONG = {
  title: kari("機械で集めた情報について"),
  body: (blog: boolean) => [
    kari("申し込みやお支払いの前には、必ず公式のページで日時を確かめてください。"),
    kari(`電車には、ハロー！プロジェクトの公式サイト・ファンクラブのサイト・${blog ? "アメブロ・" : ""}YouTube に出ている情報を、決まった時間帯に機械で読み取って並べています。`),
    kari("読み取りと読み取りの間に出た情報は、次の読み取りまで出ません。題名の書き方によっては、日時や名前を読み違えることがあります。"),
    kari(`推しメンで絞る時は、題名（YouTube は説明文の初めも）にあるフルネームか、公式の予定に付いている名前で選んでいます。${blog ? "個人のブログは、書いた人で選んでいます。" : ""}メディアには、名前の付いていないグループの情報も出ます。`),
    kari("名前が見つからなかった情報は、「グループ全体」のタブで見てください。"),
    kari("テレビ・ラジオ・WEB は、番組名の代わりに放送局や配信先の名前を出しています。"),
  ],
};

/** 店（後ろ側）。並びは推し転が先頭（すでに決まっている形） */
/** nameParts: 狭い幅で折り返してよい所（その間でだけ折れる。つなげると name と同じ） */
export const SHOPS: { key: string; name: string; nameParts?: string[]; fullName?: string; to: string; external?: boolean; line: Copy; color: string; colorDark: string; paint: string }[] = [
  { key: "oshiten", name: "推し転", fullName: "推しに転生（一時的）したので、ヲタク知識でお見送り会300枚を乗り切る", to: "/oshiten/", external: true, line: kari("お見送り会を、アイドルの側から体験する"), color: "var(--st-rose)", colorDark: "var(--st-rose-d)", paint: "#6b1f2a" },
  { key: "hi-tension", name: "ハイ！テンション", nameParts: ["ハイ！", "テンション"], to: "/hi-tension", line: kari("曲の中で手を挙げる所を、動画に合わせて練習する"), color: "var(--st-lemon)", colorDark: "var(--st-lemon-d)", paint: "#6b4a1f" },
  { key: "hai-to-diamond", name: "灰toダイヤモンド", nameParts: ["灰to", "ダイヤモンド"], to: "/hai-to-diamond", line: kari("ライブ映像に合わせて、メンバーカラーの宝石を飛ばす"), color: "var(--st-lav)", colorDark: "var(--st-lav-d)", paint: "#3d2a5c" },
  { key: "arigato-beat", name: "ありがとビート", nameParts: ["ありがと", "ビート"], to: "/arigato-beat", line: kari("コールの中身とタイミングを、動画を見ながら練習する"), color: "var(--st-peach)", colorDark: "var(--st-peach-d)", paint: "#7a3a24" },
  { key: "crossword", name: "クロスワード", nameParts: ["クロス", "ワード"], to: "/crossword", line: kari("ハロプロのクロスワードを解く・作る"), color: "var(--st-mint)", colorDark: "var(--st-mint-d)", paint: "#1f4d3a" },
  { key: "the-ballad", name: "The Ballad", nameParts: ["The ", "Ballad"], to: "/the-ballad", line: kari("2020年の The Ballad 公演で歌われた曲を探す"), color: "var(--st-sky)", colorDark: "var(--st-sky-d)", paint: "#2a3566" },
];

/** FC締切の種類の言い方（軸4: 何の締切かが分かる説明を添える。添える言葉は Hop が決めるので仮） */
export const FC_KIND: Record<string, { label: string; hint: Copy }> = {
  apply_end: { label: "申込締切", hint: kari("チケットの申し込み") },
  payment: { label: "入金締切", hint: kari("当選したチケットのお支払い") },
  goods_sale_end: { label: "通販締切", hint: kari("グッズの通信販売") },
  sale_end: { label: "販売締切", hint: kari("販売の受付") },
  // 公式スケジュールの分（締切ではなく、始まる日）
  general_sale: { label: "一般発売", hint: kari("チケットの一般発売が始まる日") },
  stream: { label: "配信", hint: kari("公演などをネットで配信する日") },
  campaign: { label: "キャンペーン", hint: kari("発売記念イベントや特典会、予約受付などの日") },
};

/** うさぎの吹き出し。to は押した時に行く先（下の GuideTarget） */
export type GuideTarget = "kiosk" | "board-fc" | "board-youtube" | "tab-group" | "turn" | "bulletin" | "shops" | "front" | "swipe";
export interface GuideLine extends Copy { to: GuideTarget }

/** 前側のうさぎ。kiosk は初めての人・推しメンを選んでいない人に最初に言う */
export const GUIDE_FRONT: Record<string, GuideLine> = {
  kiosk: { ...kari("左下の案内端末で推しメンを選ぶと、発車案内がその子の情報に絞れるよ"), to: "kiosk" },
  kioskChange: { ...kari("推しメンを変える時は、左下の案内端末へどうぞ"), to: "kiosk" },
  fc: { ...kari("FC締切の発車案内で、もうすぐ来る締切を見てね"), to: "board-fc" },
  youtube: { ...kari("YouTube のホームには、新しい動画が来てるよ"), to: "board-youtube" },
  newTrain: { ...kari("新しい情報を乗せた電車が着いたよ"), to: "board-fc" },
  groupTab: { ...kari("グループ全体の情報は「グループ全体」のタブで見られるよ"), to: "tab-group" },
  turn: { ...kari("ぼくを押すか、横に払うと後ろを向けるよ。改札の外は遊べるお店だよ"), to: "turn" },
  bulletin: { ...kari("お知らせや規約は、改札の外の掲示板に貼ってあるよ"), to: "bulletin" },
};

/** 後ろ側のうさぎ */
export const GUIDE_BACK: Record<string, GuideLine> = {
  shops: { ...kari("お店は6軒。どれも押すと入れるよ"), to: "shops" },
  bulletin: { ...kari("掲示板には、お知らせと規約と問い合わせの貼り紙があるよ"), to: "bulletin" },
  back: { ...kari("ぼくを押すか、横に払うと改札の方へ戻れるよ"), to: "front" },
};

/** 作る側が決めた言葉（Hop が決める4種類の外） */
export const UI = {
  kioskLabel: "案内端末",
  kioskOpen: "推しメンを選ぶ",
  /** 名簿が読めない時 */
  kioskError: "使えません",
  kioskChosen: (name: string) => `${name}を表示中`,
  kioskTitle: "推しメンを選ぶ",
  kioskClear: "選ぶのをやめて、全部の情報を見る",
  guideNext: "次の案内",
  guideStop: "開くのをやめる",
  countUnit: "件",
  tabsPrev: "前の名前へ送る",
  tabsNext: "次の名前へ送る",
  kioskClose: "閉じる",
  kioskGroupStep: "グループ",
  kioskMemberStep: "メンバー",
  kioskBackToGroups: "グループを選び直す",
  groupAll: "グループ全体",
  tabsLabel: "表示する情報",
  boardFc: "FC締切",
  boardYoutube: "YouTube",
  boardOpenAll: "全部見る",
  boardEmpty: "いまは何もありません。",
  boardEmptyMember: (name: string) => `${name}の名前が入った情報は、いまは何もありません。「グループ全体」も見てください。`,
  boardLoading: "読み込み中",
  boardError: "情報を読み込めませんでした",
  homeFc: "FC締切リマインダーへ",
  homeYoutube: "HELLO! VIDEO へ",
  newMark: "新着",
  /** 試作 ?an=3 の一覧で、間近の行に付ける小さい印 */
  soonMark: "間近",
  underConstruction: "建設中",
  lines: { tv: "テレビ", radio: "ラジオ", magazine: "雑誌", ameblo: "アメブロ" },
  sheetClose: "閉じる",
  sheetOfficial: "公式のページへ",
  sheetYoutube: "YouTubeで見る",
  turnBack: "後ろを向く（店と掲示板）",
  turnFront: "改札の方を向く（発車案内）",
  shopsTitle: "店",
  bulletinTitle: "掲示板",
  bulletinNews: "お知らせ",
  bulletinNotice: "お知らせ：再生回数の件について",
  bulletinTerms: "利用規約",
  bulletinPrivacy: "プライバシーポリシー",
  bulletinContact: "お問い合わせ",
  bulletinSitemap: "サイトマップ",
  bulletinHave: "持つもの・持たないもの",
  bulletinHaveSoon: "準備中",
  unofficial: "非公式のファンツールです。株式会社アップフロントグループとは関係がありません。",
  badgeLabel: "新しい情報あり",
  kariMark: "仮",
};

/** ?an=3 のお店側の、前側へ戻る札の見える字（読み上げの名前もこの字から始める） */
const TURN_FRONT = kari("前");

/** 試作「1画面の中で重ねる」（?an=1・2）の言葉。電車の名前は Hop の決定（12月20日）。hints とうさぎの台詞は Hop が決める物なので仮 */
export const LAYER = {
  ticket: "チケット",
  media: "メディア",
  sns: "SNS",
  linesLabel: "電車",
  openList: "一覧を開く",
  /** ?an=4: 中央の電車を替える札（見える字は矢印だけ。電車の名前は発車案内の見出しと2回並べないので読み上げにだけ入れる） */
  centerPrev: "‹",
  centerNext: "›",
  centerToAria: (name: string) => `${name}の電車を中央へ`,
  centerNowAria: (name: string, i: number, n: number) => `中央の電車 ${name}（${i}本目／${n}本）`,
  /** ?an=5 の読み上げ【仮】 */
  naraToAria: (name: string) => `${name}の電車を手前に出す`,
  naraEndAria: (k: "prev" | "next") => (k === "prev" ? "前の電車はありません" : "次の電車はありません"),
  naraNowAria: (name: string, i: number, n: number) => `手前は${name}の電車です。${n}本中${i}本目です。`,
  /** ?an=5 の脇の発車案内の、読めない時・読んでいる間の短い印 */
  sideError: "失敗",
  sideLoading: "読込中",
  /** ?an=4 &tsuri=2: ホーム1つに1台の発車案内の、番線の札 */
  track: (n: number) => `${n}番線`,
  near: "間近",
  nearLong: "締切間近",
  onSale: "発売",
  bulletinOpen: "お知らせ・規約",
  backTabsLabel: "店と掲示板",
  /** 後ろ側の壁際の板の名前（中身に合わせた仮の名前） */
  backBoard: kari("店と掲示板"),
  backBoardState: (shops: number, papers: number) => `店${shops}・貼り紙${papers}`,
  backBoardAria: (shops: number, papers: number) => `店と掲示板を開く（店${shops}軒・掲示板${papers}件）`,
  /** 前側の案内端末の横の、振り向いた先を知らせる札 */
  turnChip: kari("後ろ"),
  turnChipAria: (shops: number, papers: number) => `後ろを向く（店${shops}軒・掲示板${papers}件）`,
  turnFront: "改札の方を向く（電車）",
  boardError: "情報を読み込めませんでした。時間をおいて、ページを再読み込みしてください。",
  /** 上の文を、折ってよい所で分けた物（発車案内の3行の所） */
  boardErrorParts: ["情報を読み込めませんでした。", "時間をおいて、", "ページを再読み込みしてください。"],
  /** 同じ文。幅の狭い発車案内（並べ方1）で3行に収まる所で折る */
  boardErrorWords: ["情報を", "読み込め", "ませんでした。", "時間をおいて、", "ページを", "再読み込み", "してください。"],
  openListOf: (name: string) => `${name}の一覧を開く`,
  /** 推しで絞っている時の、札の読み上げに足す言葉 */
  filterOf: (label: string) => `${label}の分`,
  allMark: "全体",
  allMarkLong: "グループ全体にも新着や締切間近あり",
  /** ?an=3 の「全体」の印の直し案（&zentai=1・2）の読み上げ */
  allFreshLong: (n: number) => `グループ全体に新着${n}件`,
  allNearLong: (n: number) => `グループ全体に締切間近${n}件`,
  allCountLong: (n: number) => `グループ全体は${n}件`,
  /** ?an=3 の電光掲示板の短い日時 */
  tomorrow: "明日",
  yesterday: "昨日",
  /** 見本の電車（メディア・SNS）の電光掲示板の見出しの札 */
  sampleTag: "見本",
  /** 一部を止めている時の、電車の説明 */
  hintFcOnly: kari("ファンクラブの申し込み・入金・通販の締切です"),
  hintOfficialOnly: kari("一般発売・配信・キャンペーンの日です"),
  hintDiaryOnly: kari("研修生のリハーサル日記の、直近2週間分です"),
  hintBlogOnly: kari("直近2週間のアメブロです"),
  /** 一部だけ取れていない時 */
  lostTicket: kari("一般発売・配信・キャンペーンの情報は、いま読み込めていません。"),
  /** 公式の側が3日止まっている時（読み直しても直らない） */
  downTicket: kari("一般発売・配信・キャンペーンの新しい情報を集められていません。公式のページで確かめてください。"),
  lostFc: kari("ファンクラブの締切は、いま読み込めていません。時間をおいて、ページを再読み込みしてください。"),
  /** 締切を先に出した時の、後から届く分 */
  lateLoading: "一般発売・配信・キャンペーンは読込中です",
  lateShow: (n: number) => `一般発売・配信・キャンペーンの${n}件も表示する`,
  lateNone: (name: string | null) => `${name ? `${name}の名前が入った` : ""}一般発売・配信・キャンペーンは、いまありません。`,
  noDeadlineYet: (name: string | null) => `${name ? `${name}の名前が入った` : ""}ファンクラブの締切は、いまありません。`,
  /** アメブロを止めていて、SNS に並べる物が無い時。「グループ全体」にも無いので、そちらへは案内しない */
  blogOff: "アメブロの新着は、いまは出していません。",
  blogOffGo: "下の「公式アカウント」からブログを開けます。",
  lostBlog: kari("アメブロは、いま読み込めていません。"),
  lostDiary: kari("リハーサル日記は、いま読み込めていません。"),
  /** 出どころが3日止まっている時（読み直しても直らない）・自分で止めている時 */
  sourceDown: "新しい情報を集められていません。公式のページで確かめてください。",
  lineStopped: "いまは表示を止めています。",
  boardDownWords: ["新しい情報を", "集められて", "いません。", "公式の", "ページで", "確かめて", "ください。"],
  tabStopped: "停止中",
  boardStopped: "表示を止めています",
  /** 開いた一覧の読み込みが終わった時の、読み上げだけの知らせ */
  listLoaded: (name: string, n: string) => `${name} ${n}`,
  hintSample: kari("見本です。本物の情報はまだ入っていません"),
  /** メディアと SNS の一覧の各行の行き先 */
  goDetail: "くわしいページへ",
  goSchedule: "公式の予定表へ",
  goBlog: "ブログを読む",
  goDiary: "日記を読む",
  everyGroup: "ハロプロ全体",
  groupsMore: (first: string, n: number) => `${first} ほか${n}組`,
  /** SNS の一覧の終わりの、公式アカウントの入口 */
  accountsTitle: "公式アカウント",
  accountNames: { x: "X", instagram: "Instagram", tiktok: "TikTok", blog: "ブログ" },
  newsFreshAria: (n: number) => `新しいお知らせ${n}件`,
  /** ?an=3 の読み上げ: 貼り紙の数え方 */
  paperUnit: "枚",
  /** ?an=3 の読み上げ: 読む上限に当たった件数 */
  countAtLeast: (n: number) => `${n}件以上`,
  /** ?an=3 の電光掲示板の中だけの、0件の短い文（一覧の中は今の長い文のまま） */
  boardEmptyShort: kari("いまはありません"),
  /** ?an=5 の発車案内の、中身の無い行（言葉は Hop の指示 2026-12-26） */
  boardNone: "何もありません",
  boardBarTime: "--:--",
  /** ?an=3 の読み上げ: 「後ろ」の札（6 は貼り紙の数） */
  turnChipAria3: (shops: number, papers: number) => `後ろを向く（店${shops}軒・貼り紙${papers}枚）`,
  /** ?an=3 の読み上げ: うさぎのボタン（札と同じ名前が2つ並ばないよう、役が分かる名前） */
  rabbitBack: "駅員うさぎ 後ろを向く",
  rabbitFront: "駅員うさぎ ホームの方を向く",
  /** ?an=3 のお店側の、前側へ戻る札（前側の「後ろ」の札と同じ形・同じ場所） */
  turnChipFront: TURN_FRONT,
  turnChipFrontState: (lines: number) => `電車${lines}本`,
  turnChipFrontAria: (lines: number) => `${TURN_FRONT.text}へ ホームの方を向く（電車${lines}本）`,
  /** ?an=3 のお店側の掲示板を開く（並びの端）の読み上げ */
  backBoardOpenAria: (papers: number) => `掲示板を開く（貼り紙${papers}枚）`,
  /** ?an=3 の貼り紙・断りの文・窓の見出しの入口の、言葉の切れ目（「|」で折ってよい所。ここ以外では折らない） */
  paperBreaks: {
    "お知らせ：再生回数の件について": "お知らせ：|再生回数の|件について",
    "機械で集めた情報について": "機械で|集めた|情報について",
    "プライバシーポリシー": "プライバシー|ポリシー",
    "持つもの・持たないもの": "持つもの・|持たないもの",
    "FC締切リマインダーへ": "FC締切|リマインダーへ",
    "非公式のファンツールです。株式会社アップフロントグループとは関係がありません。": "非公式の|ファンツールです。|株式会社|アップフロントグループとは|関係が|ありません。",
  } as Record<string, string>,
  groupAllOf: (group: string) => `${group} グループ全体`,
  groupAllShort: "グループ全体",
  hints: {
    fc: kari("ファンクラブの締切と、一般発売・配信・キャンペーンの日です"),
    media: kari("テレビ・ラジオ・WEB に出る日と、雑誌や CD などの発売日です"),
    youtube: null,
    sns: kari("直近2週間のアメブロと、研修生のリハーサル日記です"),
  } as Record<"fc" | "media" | "youtube" | "sns", Copy | null>,
};

/** 公式の予定の行き先。くわしいページが無い物は、公式の予定表へ行く */
export const officialGo = (url: string | null) => (url === "https://helloproject.com/schedule/" ? LAYER.goSchedule : LAYER.goDetail);

/** 試作（?an=1・2）のうさぎの台詞。発車案内が下に無い形に合わせた言い方（仮） */
export const GUIDE_LAYER: Record<string, GuideLine> = {
  kiosk: { ...kari("左下の案内端末で推しメンを選ぶと、電車の一覧がその子の情報に絞れるよ"), to: "kiosk" },
  fc: { ...kari("チケットの電車を押すと、もうすぐ来る締切が見られるよ"), to: "board-fc" },
  youtube: { ...kari("YouTube の電車に、新しい動画が来てるよ"), to: "board-youtube" },
  groupTab: { ...kari("グループ全体の情報は、電車の一覧の「グループ全体」で見られるよ"), to: "tab-group" },
};

/** ?an=5 の吹き出しで、折ってよい所（言葉の途中で折らない） */
export const GUIDE_BREAKS: Record<string, string> = {
  "横にスワイプするか ‹ › を押すと、ほかの電車が手前に来るよ": "横に|スワイプするか |‹\u00a0› を|押すと、|ほかの|電車が|手前に|来るよ",
  "ぼくを押すと後ろを向けるよ。後ろには遊べるお店があるよ": "ぼくを|押すと|後ろを|向けるよ。|後ろには|遊べる|お店が|あるよ",
  "左下の案内端末で推しメンを選ぶと、電車の一覧がその子の情報に絞れるよ": "左下の|案内端末で|推しメンを|選ぶと、|電車の|一覧が|その子の|情報に|絞れるよ",
  "推しメンを変える時は、左下の案内端末へどうぞ": "推しメンを|変える時は、|左下の|案内端末へ|どうぞ",
  "チケットの電車を押すと、もうすぐ来る締切が見られるよ": "チケットの|電車を|押すと、|もうすぐ|来る|締切が|見られるよ",
  "YouTube の電車に、新しい動画が来てるよ": "YouTube の|電車に、|新しい|動画が|来てるよ",
  "グループ全体の情報は、電車の一覧の「グループ全体」で見られるよ": "グループ全体の|情報は、|電車の|一覧の|「グループ全体」で|見られるよ",
  "新しい情報を乗せた電車が着いたよ": "新しい|情報を|乗せた|電車が|着いたよ",
  "道具の使い方は、後ろの掲示板の「サイトマップ」から見られるよ": "道具の|使い方は、|後ろの|掲示板の|「サイトマップ」から|見られるよ",
  "チケットの電車を押すと、FC締切リマインダーへの入口があるよ": "チケットの|電車を|押すと、|FC締切|リマインダーへの|入口が|あるよ",
  "YouTube の電車を押すと、HELLO! VIDEO への入口があるよ": "YouTube の|電車を|押すと、|HELLO! VIDEO への|入口が|あるよ",
  "チケットの電車に、新しい情報が来てるよ": "チケットの|電車に、|新しい|情報が|来てるよ",
  "いま開けているよ。少し待ってね": "いま|開けて|いるよ。|少し|待ってね",
  "ページを開けなかったよ。ここを押すと、もう一度試せるよ": "ページを|開けなかったよ。|ここを|押すと、|もう一度|試せるよ",
  "お店は6軒。どれも押すと入れるよ": "お店は|6軒。|どれも|押すと|入れるよ",
  "掲示板には、お知らせと規約と問い合わせの貼り紙があるよ": "掲示板には、|お知らせと|規約と|問い合わせの|貼り紙が|あるよ",
  "横にスワイプするか ‹ › を押すと、ほかのお店が手前に来るよ": "横に|スワイプするか |‹\u00a0› を|押すと、|ほかの|お店が|手前に|来るよ",
  "手前のお店は、押すと入れるよ。この吹き出しは6軒の一覧を開くよ": "手前の|お店は、|押すと|入れるよ。|この|吹き出しは|6軒の|一覧を|開くよ",
  "ぼくを押すと、電車のホームへ戻れるよ": "ぼくを|押すと、|電車の|ホームへ|戻れるよ",
  "ぼくを押すか、横に払うと改札の方へ戻れるよ": "ぼくを|押すか、|横に|払うと|改札の|方へ|戻れるよ",
};
/** ?an=5&omise= のお店側（試作 2026-12-23）の言葉とうさぎの台詞【仮】 */
export const OMISE = {
  toAria: (name: string) => `${name}を手前に出す`,
  endAria: (k: "prev" | "next") => (k === "prev" ? "前の店はありません" : "次の店はありません"),
  nowAria: (name: string, i: number, n: number) => `手前は${name}です。${n}つのうち${i}つ目です。`,
  boardLine: kari("お知らせ・規約・問い合わせの貼り紙"),
  /** 狭い所で、言葉の途中で折れないようにする区切り（文は変えない） */
  breaks: {
    "お見送り会を、アイドルの側から体験する": "お見送り会を、|アイドルの|側から|体験する",
    "曲の中で手を挙げる所を、動画に合わせて練習する": "曲の中で|手を|挙げる所を、|動画に|合わせて|練習する",
    "ライブ映像に合わせて、メンバーカラーの宝石を飛ばす": "ライブ映像に|合わせて、|メンバーカラーの|宝石を|飛ばす",
    "コールの中身とタイミングを、動画を見ながら練習する": "コールの|中身と|タイミングを、|動画を|見ながら|練習する",
    "ハロプロのクロスワードを解く・作る": "ハロプロの|クロスワードを|解く・作る",
    "2020年の The Ballad 公演で歌われた曲を探す": "2020年の |The Ballad |公演で|歌われた|曲を|探す",
    "お知らせ・規約・問い合わせの貼り紙": "お知らせ・|規約・|問い合わせの|貼り紙",
    プライバシーポリシー: "プライバシー|ポリシー",
    利用規約: "利用|規約",
    お問い合わせ: "お問い|合わせ",
  } as Record<string, string>,
};
/** ページを開けている間と、つながらなくて開けなかった時の知らせ【仮】 */
export const GUIDE_GO = {
  wait: kari("いま開けているよ。少し待ってね"),
  fail: kari("ページを開けなかったよ。ここを押すと、もう一度試せるよ"),
};
export const GUIDE_OMISE: Record<string, GuideLine> = {
  swipe: { ...kari("横にスワイプするか ‹ › を押すと、ほかのお店が手前に来るよ"), to: "swipe" },
  shops: { ...kari("手前のお店は、押すと入れるよ。この吹き出しは6軒の一覧を開くよ"), to: "shops" },
  back: { ...kari("ぼくを押すと、電車のホームへ戻れるよ"), to: "front" },
};
/** ?an=5 のうさぎの台詞（払うと電車が入れ替わる形に合わせた言い方。仮） */
export const GUIDE_NARA: Record<string, GuideLine> = {
  swipe: { ...kari("横にスワイプするか ‹ › を押すと、ほかの電車が手前に来るよ"), to: "swipe" },
  newTicket: { ...kari("チケットの電車に、新しい情報が来てるよ"), to: "board-fc" },
  bulletin: { ...kari("道具の使い方は、後ろの掲示板の「サイトマップ」から見られるよ"), to: "bulletin" },
  toFc: { ...kari("チケットの電車を押すと、FC締切リマインダーへの入口があるよ"), to: "board-fc" },
  toVideo: { ...kari("YouTube の電車を押すと、HELLO! VIDEO への入口があるよ"), to: "board-youtube" },
  turn: { ...kari("ぼくを押すと後ろを向けるよ。後ろには遊べるお店があるよ"), to: "turn" },
};
