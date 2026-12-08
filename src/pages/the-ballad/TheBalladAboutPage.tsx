import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { SHOWS, SETLIST, VIDEO_LINKS } from "@/data/the-ballad";
import omakeRaw from "@/data/the-ballad/omake.json";
import omakeChusenRaw from "@/data/the-ballad/omakeChusen.json";
import { s } from "../news/style";

// The Balladデータベースの説明のページ（/the-ballad/about）。
// AdSense の「有用性の低いコンテンツ」への手当ての見本の1枚（Hop 決定 2026-12-09「見本は The Ballad」）。
// 道具の画面は触らず、「これは何で・なぜ作ったか・誰がどう使うか・データの出どころ」を自分の言葉で書く場所。
// 作った理由の段落は、Hop が X に出した告知（2026-07-11）の言葉を材料にしている。
// 数字は手で書かず、画面と同じデータから毎回数える（データを直しても食い違わない）。
// 見た目はお知らせ・プライバシーポリシーと同じ定義（src/pages/news/style.ts）。

const isEnsemble = (member: string) => member.startsWith("全員");

// "9/19(土)" → "9月19日"
const jpDate = (d: string) => d.replace(/^(\d+)\/(\d+).*$/, "$1月$2日");

function countBy<T>(items: T[], key: (item: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const stat: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: "1rem", padding: "0.45rem 0", borderBottom: "1px solid #eceeef" };
const statNum: React.CSSProperties = { fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

export default function TheBalladAboutPage() {
  useEffect(() => {
    document.title = "The Balladデータベースについて | hop-up-tools";
  }, []);

  const n = useMemo(() => {
    const solo = SETLIST.filter((e) => !isEnsemble(e.member));
    const ensemble = SETLIST.filter((e) => isEnsemble(e.member));
    const soloSongs = countBy(solo, (e) => `${e.songCore}\u0000${e.artist}`);
    const ensembleSongs = countBy(ensemble, (e) => e.songCore);
    const ensembleShows = (song: string) => new Set(ensemble.filter((e) => e.songCore === song).map((e) => e.showNo)).size;
    return {
      shows: SHOWS.length,
      first: jpDate(SHOWS[0]?.date ?? ""),
      last: jpDate(SHOWS[SHOWS.length - 1]?.date ?? ""),
      venues: new Set(SHOWS.map((x) => x.venue)).size,
      prefs: new Set(SHOWS.map((x) => x.pref)).size,
      total: SETLIST.length,
      solo: solo.length,
      ensemble: ensemble.length,
      soloSongCount: soloSongs.length,
      soloMembers: new Set(solo.map((e) => e.member)).size,
      artists: new Set(solo.map((e) => e.artist)).size,
      videos: new Set(VIDEO_LINKS.map((v) => v.videoId)).size,
      scenes: VIDEO_LINKS.length,
      topSolo: soloSongs.slice(0, 5).map(([k, c]) => {
        const [song, artist] = k.split("\u0000");
        return { song, artist, count: c };
      }),
      topEnsemble: ensembleSongs.slice(0, 2).map(([song]) => ({ song, shows: ensembleShows(song) })),
      studio: (omakeRaw as unknown[]).length,
      chusen: (omakeChusenRaw as unknown[]).length,
    };
  }, []);

  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><div style={s.wrap}>
      <Link to="/the-ballad" style={s.back}>← The Balladデータベースへ</Link>
      <h1 style={s.header}>The Balladデータベースについて</h1>
      <div style={{ ...s.meta, marginBottom: "2rem" }}>非公式のファンツールです</div>

      <p style={s.p}>
        The Balladデータベースは、2020年の秋に開かれた「Hello! Project 2020 〜The Ballad〜」で歌われた曲を、曲・メンバー・公演の3つの向きから探せるリンク集です。
        見つけた曲は、ハロプロの公式 YouTube に残っているダイジェスト映像の、その曲の頭から再生できます。
      </p>

      <h2 style={s.h2}>The Ballad とは</h2>
      <p style={s.p}>
        Hello! Project（ハロプロ）のメンバーが、ほかのアーティストのバラードを1人ずつ歌い継いだ秋のツアーです。
        コロナ禍の中、2020年{n.first}から{n.last}まで、{n.prefs}都道府県・{n.venues}会場で{n.shows}公演が開かれました。
        公演ごとに出演するメンバーと曲が入れ替わるので、同じ曲でも歌う人と会場が違う記録がたくさん残っています。
      </p>

      <h2 style={s.h2}>作った理由</h2>
      <p style={s.p}>
        ハロプロの公式 YouTube（アップフロントチャンネル）には、この秋のツアーのダイジェスト映像が{n.videos}本残っています。
        ただ、どの映像に誰のどの曲が入っているかは、開いて見るまで分かりません。
        そこで、映像の中の1曲1曲を曲別・メンバー別・公演別に整理し、見たい場面へまっすぐ行けるようにしました。
      </p>

      <h2 style={s.h2}>数字で見る The Ballad</h2>
      <div style={{ marginBottom: "1rem" }}>
        <div style={stat}><span>公演</span><span style={statNum}>{n.shows}公演</span></div>
        <div style={stat}><span>会場</span><span style={statNum}>{n.venues}会場（{n.prefs}都道府県）</span></div>
        <div style={stat}><span>歌われた曲（のべ）</span><span style={statNum}>{n.total}曲</span></div>
        <div style={stat}><span>　うち1人で歌った曲</span><span style={statNum}>{n.solo}曲</span></div>
        <div style={stat}><span>　うち全員で歌った曲</span><span style={statNum}>{n.ensemble}曲</span></div>
        <div style={stat}><span>1人で歌われた曲の種類</span><span style={statNum}>{n.soloSongCount}曲</span></div>
        <div style={stat}><span>原曲のアーティスト</span><span style={statNum}>{n.artists}組</span></div>
        <div style={stat}><span>1人で歌ったメンバー</span><span style={statNum}>{n.soloMembers}人</span></div>
        <div style={stat}><span>曲の頭から再生できる場面</span><span style={statNum}>{n.scenes}か所</span></div>
      </div>
      <p style={s.p}>1人で歌われた回数が多かった曲は、次の5曲です。</p>
      <ol style={{ paddingLeft: "1.5rem", margin: "0 0 0.75rem", listStyle: "decimal" }}>
        {n.topSolo.map((t) => (
          <li key={t.song + t.artist}>{t.song}（{t.artist}）… {t.count}回</li>
        ))}
      </ol>
      <p style={s.p}>
        全員で歌う曲は、{n.topEnsemble.map((t) => `「${t.song}」が${t.shows}公演`).join("、")}で歌われました。
      </p>
      <p style={s.note}>数字は、このデータベースに入っている記録から数えています。</p>

      <h2 style={s.h2}>使い方</h2>
      <p style={s.p}>画面の上の5つの切り替えで、探し方を選びます。</p>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.75rem" }}>
        <li><strong>Songs</strong> … 曲名や原曲のアーティストから探します。同じ曲が何回歌われたかが分かり、「聴き比べ」で別の公演の歌唱に切り替えながら聴けます。</li>
        <li><strong>Members</strong> … メンバーごとに、そのメンバーが歌った曲を並べます。</li>
        <li><strong>Shows</strong> … 日付と会場ごとに、その公演で歌われた曲を順番に並べます。</li>
        <li><strong>Mine</strong> … 自分が行った公演に印を付けると、その公演の曲をまとめて見返せます。印はこの端末の中にだけ残り、ログインは要りません。</li>
        <li><strong>Omake</strong> … スタジオで録ったソロの映像{n.studio}本と、歌う順番を決める抽選会の舞台裏{n.chusen}本を並べます。クイズ「どの公演のふるさと？」もここから遊べます。</li>
      </ul>
      <p style={s.p}>
        「▶ 動画あり」を押すと、映像で見られる曲だけに絞れます。
        再生した場所が曲の頭とずれていた時は、映像の下の「不具合を報告」から知らせてください。
      </p>

      <h2 style={s.h2}>こんな時に</h2>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.75rem" }}>
        <li>当時いくつもの会場へ行った人は、Shows や Mine から、行った日の歌をもう一度見られます。</li>
        <li>1つのグループを追っている人は、Members から、そのグループのメンバーが歌った曲をまとめて見られます。</li>
        <li>当時を知らない人は、Songs で知っている曲を探すところから始めると、入りやすくなります。</li>
      </ul>

      <h2 style={s.h2}>データの出どころ</h2>
      <p style={s.p}>
        公演ごとの曲と歌った人は、ファンの有志がまとめたセットリストの表をもとにしています。
        再生する場所は、ダイジェスト映像の中の曲と曲のあいだの暗転を機械で見つけ、セットリストと突き合わせて決めています。
        映像は YouTube の公式の映像をそのまま埋め込んで再生していて、このサイトは映像を持っていません。
      </p>

      <h2 style={s.h2}>関連するページ</h2>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 2rem" }}>
        <li><Link to="/the-ballad" style={s.link}>The Balladデータベースを開く</Link></li>
        <li><Link to="/" style={s.link}>hop-up-tools のトップ</Link></li>
        <li><Link to="/news" style={s.link}>お知らせ</Link></li>
      </ul>

      <p style={{ ...s.note, marginTop: "2.5rem" }}>
        非公式ファンツール。株式会社アップフロントグループとは無関係です。
      </p>
    </div></div>
  );
}
