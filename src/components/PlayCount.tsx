// 説明ページに出す「公式の再生回数」の文。中身は src/data/play-count.json（状態表）から作る。
import { Link } from "react-router-dom";
import { formatDate } from "../pages/news/news";
import { quote, s } from "../pages/news/style";
import { findPlayCountTool, onPageFeatures, playCountNews, PLAY_COUNT, toolVerdict, VERDICT_TEXT } from "../data/playCount";

/** 機能の説明のすぐそばに置く1段落。lead は「どの再生の話か」で、後ろの文は状態表の判定から付く。more は、そのページで最初の1か所だけに付ける（下の段落への案内が付く） */
export function PlayCountHere({ tool, ids, lead, more }: { tool: string; ids: string[]; lead: string; more?: boolean }) {
  const features = findPlayCountTool(tool).features.filter((f) => ids.includes(f.id));
  const verdict = features[0]?.verdict;
  if (features.length !== ids.length || features.some((f) => f.verdict !== verdict) || (verdict !== "native" && verdict !== "site")) {
    throw new Error(`状態表の判定がそろっていません: ${tool} ${ids.join(",")}`);
  }
  return (
    <p style={s.p}>
      {lead}
      {verdict === "site" ? "動画に元から付いている再生ボタンではなく、このサイトからの命令で始まります。この始まり方の YouTube の再生は、" : "動画に元から付いている再生ボタンで始まります。公式の再生回数については、"}
      {VERDICT_TEXT[verdict]}
      {more && <>{verdict === "site" ? "理由" : "条件"}は、このページの「<a href="#play-count" style={s.link}>公式の再生回数について</a>」に書いています。</>}
    </p>
  );
}

/** 「公式の再生回数について」の段落 */
export function PlayCountSection({ tool: id }: { tool: string }) {
  const tool = findPlayCountTool(id);
  const verdict = toolVerdict(tool);
  const news = playCountNews();
  const list = (v: "native" | "site") => (
    <ul style={{ listStyle: "disc", paddingLeft: "1.25rem", margin: "0 0 0.75rem" }}>
      {onPageFeatures(tool, v).map((f) => <li key={f.id} style={{ marginBottom: "0.4rem" }}>{f.item}</li>)}
    </ul>
  );
  return (
    <>
      <h2 id="play-count" tabIndex={-1} style={{ ...s.h2, outline: "none" }}>公式の再生回数について</h2>
      <p style={s.p}>YouTube は、<a href={news.evidence.sourceUrl} target="_blank" rel="noopener noreferrer" style={s.link}>開発者向けの説明書</a>に、公式の再生回数についての次の注記を載せています（日本語の訳は、このサイトによるものです）。</p>
      <p style={quote}>{news.evidence.translation}</p>
      {verdict === "mixed" && <p style={s.p}>{tool.shortName ?? tool.name}の再生の始まり方は、{VERDICT_TEXT.mixed}</p>}
      {verdict !== "site" && (
        <>
          <p style={s.p}>次の再生は、動画に元から付いている再生ボタンで始まります。公式の再生回数については、{VERDICT_TEXT.native}</p>
          {list("native")}
        </>
      )}
      {verdict !== "native" && (
        <>
          <p style={s.p}>次の再生は、動画に元から付いている再生ボタンではなく、このサイトからの命令で始まります。この始まり方の再生は、{VERDICT_TEXT.site}</p>
          {list("site")}
        </>
      )}
      <p style={s.p}>
        始まり方は、{formatDate(PLAY_COUNT.checkedAt)}に、このサイトのプログラムで確かめました。再生回数についてのこれまでの経緯は、お知らせ「<Link to={news.path} style={s.link}>{news.title}</Link>」に書いています。
      </p>
    </>
  );
}

/** 道具ごとの状態の一覧。お知らせの記事に出すための物（news.json の記事に "playCountStatus": true と書くと出る） */
export function PlayCountStatusList() {
  return (
    <>
      <h2 style={s.h2}>道具ごとの状態（{formatDate(PLAY_COUNT.checkedAt)}に確認）</h2>
      <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
        {PLAY_COUNT.tools.map((t) => {
          const verdict = toolVerdict(t);
          return (
            <li key={t.id} style={{ marginBottom: "0.6rem" }}>
              <strong>{t.name}</strong>　{VERDICT_TEXT[verdict]}
              {verdict === "mixed" && (
                <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
                  {(["native", "site"] as const).flatMap((v) => onPageFeatures(t, v).map((f) => <li key={f.id}>{f.item}: {VERDICT_TEXT[v]}</li>))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
