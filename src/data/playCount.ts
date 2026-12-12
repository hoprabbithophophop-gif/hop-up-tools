// YouTube の公式の再生回数についての状態（元は play-count.json の1つだけ）。
// 説明ページの文（src/components/PlayCount.tsx）は全部ここから出す。お知らせに表を出す時も同じ元を使う。
//
// 書き方の決まり（Hop 決定 2026-12-12）:
//   - 外に出す判定の文は、下の VERDICT_TEXT の3種類だけ。文を足したり言い換えたりしない
//   - 「必ず加算される」と書かない。「対応済み」「対応しない」と書かない。読む人への呼びかけを書かない
//   - 公式で確かめていない条件（何秒以上見る、など）は書かない
import raw from "./play-count.json";
import { findNews } from "../pages/news/news";

/** native: 動画に元から付いている再生ボタンで始まる / site: サイトの側からの命令で始まる / outside: YouTube の画面を別に開く（判定の対象外） / unverified: 公式の条件に当たるか確かめられていない（説明ページには出さない） */
export type FeatureVerdict = "native" | "site" | "outside" | "unverified";
export type ToolVerdict = "native" | "site" | "mixed";

export interface PlayCountFeature {
  id: string;
  label: string;
  /** 始まり方（状態表の欄） */
  start: string;
  /** 説明ページの一覧に出す短い言い方。onPage の物だけ持つ */
  item?: string;
  verdict: FeatureVerdict;
  /** 説明ページに出すか。画面に入口の無い機能・開発用の画面・YouTube を別に開くだけの物は出さない */
  onPage: boolean;
  evidence: { file: string; line: number; text: string }[];
  note?: string;
}
export interface PlayCountTool {
  id: string;
  /** お知らせに書いた呼び名と同じにする */
  name: string;
  /** 画面での名前が name と違う時だけ持つ。説明ページの文はこちらを使う */
  shortName?: string;
  path: string;
  features: PlayCountFeature[];
}

export const PLAY_COUNT = raw as unknown as { checkedAt: string; newsId: string; tools: PlayCountTool[]; noVideo: { name: string; path: string }[] };

export const VERDICT_TEXT: Record<ToolVerdict, string> = {
  native: "YouTubeが公開している条件に合う始め方です。数えるかはYouTube側の判定です。",
  site: "現在は公式の再生回数に入りません。",
  mixed: "機能ごとに混在しています。",
};

export function findPlayCountTool(id: string): PlayCountTool {
  const tool = PLAY_COUNT.tools.find((t) => t.id === id);
  if (!tool) throw new Error(`play-count.json に ${id} がありません`);
  return tool;
}

export const onPageFeatures = (tool: PlayCountTool, verdict: FeatureVerdict) => tool.features.filter((f) => f.onPage && f.verdict === verdict);

/** 道具ぜんたいの判定。機能の判定から決める（手では書かない） */
export function toolVerdict(tool: PlayCountTool): ToolVerdict {
  const native = onPageFeatures(tool, "native").length > 0;
  const site = onPageFeatures(tool, "site").length > 0;
  return native && site ? "mixed" : native ? "native" : "site";
}

/** 経緯を書いたお知らせ。公式の注記の訳と出どころもここから取る（同じ注記を2か所に書かない） */
export const playCountNews = () => {
  const item = findNews(PLAY_COUNT.newsId);
  if (!item?.evidence) throw new Error("再生回数のお知らせが見つかりません");
  return { title: item.title, path: `/news/${item.id}`, evidence: item.evidence };
};
