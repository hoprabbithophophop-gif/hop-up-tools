import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { SHOWS, SETLIST, VIDEO_LINKS, findVideo, haloVideos } from "@/data/the-ballad";
import haloRaw from "@/data/the-ballad/halostation.json";
import furusatoRaw from "@/data/the-ballad/furusato.json";
import omakeRaw from "@/data/the-ballad/omake.json";
import omakeChusenRaw from "@/data/the-ballad/omakeChusen.json";
import { PlayCountHere, PlayCountSection } from "../../components/PlayCount";
import { N } from "../../components/Fig";
import { CompareFig, MineFig, QuizFig, ReportFig, SongFig, TabsFig } from "./aboutFigures";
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

// 数字の行。読み上げで「7項目の一覧」と伝わるよう ul/li にする。狭い幅で字を大きくした時は、数字を次の行へ落とす（横にはみ出さない）
const stat: React.CSSProperties = { display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: "1rem", padding: "0.45rem 0", borderBottom: "1px solid #eceeef" };
// 薄い字は、地の色との濃さの差が 4.5:1 を超える #585f6c（サイトにある色。6.1:1）にする。お知らせと共通の #777 / #9a9ea1 は届かないため、このページだけ上書きする
const SUB = "#585f6c";
// 押せる高さを 44px にする（字の見た目は変えず、上下の余白だけ広げる）
const back: React.CSSProperties = { ...s.back, color: SUB, padding: "11px 0", margin: "-11px 0 calc(1.5rem - 11px)" };
const footLink: React.CSSProperties = { ...s.link, display: "inline-block", padding: "10px 0" };
const statNum: React.CSSProperties = { fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

export default function TheBalladAboutPage() {
  useEffect(() => {
    document.title = "The Balladデータベースについて | hop-up-tools";
  }, []);

  const n = useMemo(() => {
    const solo = SETLIST.filter((e) => !isEnsemble(e.member));
    const soloSongs = countBy(solo, (e) => `${e.songCore}\u0000${e.artist}`);
    return {
      shows: SHOWS.length,
      first: jpDate(SHOWS[0]?.date ?? ""),
      last: jpDate(SHOWS[SHOWS.length - 1]?.date ?? ""),
      venues: new Set(SHOWS.map((x) => x.venue)).size,
      prefs: new Set(SHOWS.map((x) => x.pref)).size,
      solo: solo.length,
      soloSongCount: soloSongs.length,
      soloSongsWithVideo: new Set(
        solo.filter((e) => findVideo(e.showNo, e.member, e.songCore) || haloVideos(e.member, e.songCore).length > 0).map((e) => `${e.songCore}\u0000${e.artist}`)
      ).size,
      soloMembers: new Set(solo.flatMap((e) => e.member.split(" × "))).size,
      artists: new Set(solo.map((e) => e.artist)).size,
      videos: new Set(VIDEO_LINKS.map((v) => v.videoId)).size,
      scenes: VIDEO_LINKS.filter((v) => !isEnsemble(v.member)).length,
      topSolo: soloSongs.slice(0, 5).map(([k, c]) => {
        const [song, artist] = k.split("\u0000");
        return { song, artist, count: c };
      }),
      halo: (haloRaw as unknown[]).length,
      furusatoClips: (furusatoRaw as unknown[]).length,
      furusato: new Set(SETLIST.filter((e) => isEnsemble(e.member) && e.songCore === "ふるさと").map((e) => e.showNo)).size,
      studio: (omakeRaw as unknown[]).length,
      chusen: (omakeChusenRaw as unknown[]).length,
    };
  }, []);

  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><main style={s.wrap}>
      <Link to="/the-ballad" style={back}><span aria-hidden="true">← </span>The Balladデータベースへ</Link>
      <h1 style={s.header}>The Balladデータベースについて</h1>

      <p style={s.p}>
        The Balladデータベースでは、2020年の秋に開かれた「Hello! Project 2020 〜The Ballad〜」で歌われた曲を、曲・メンバー・公演のどれからでも探せます。
        秋の公演でメンバーが歌い継いだ{n.soloSongCount}曲のうち{n.soloSongsWithVideo}曲は、ハロプロの公式 YouTube の映像で見られます。
      </p>

      <h2 style={s.h2}>The Ballad とは</h2>
      <p style={s.p}>
        このデータベースが扱う The Ballad は、2020年{n.first}から{n.last}まで開かれた秋の公演です。メンバーがほかのアーティストのバラードを1人ずつ歌い継ぎ、出演メンバーと曲は公演ごとに入れ替わりました。
      </p>
      <p style={s.p}>
        秋の公演のうち、12月2日の日本武道館はこのデータベースに入れていません。この日はユニットやグループがハロプロの曲を歌う内容で、ほかのアーティストの曲を歌い継ぐ公演ではありませんでした。
      </p>
      <p style={s.p}>
        同じ年の夏には「Hello! Project 2020 Summer COVERS 〜The Ballad〜」が開かれました。夏の公演は、このデータベースの公演の一覧には入っていませんが、歌唱の一部は、下に書く「ハロ！ステ」の映像で見られます。Summer COVERS で披露された曲の一部は、スタジオで録った映像をハロプロの公式 YouTube が公開していて、データベースの画面の上にある Omake ボタンから見られます。
      </p>

      <h2 style={s.h2}>作った理由</h2>
      <p style={s.p}>
        ハロプロの公式 YouTube の1つ、アップフロントチャンネルには、秋の公演の一部を抜き出したダイジェスト映像が{n.videos}本あります。1本には1公演分、または同じ日の2公演分の曲が入っていて、曲ごとに歌うメンバーが変わるので、どの映像に誰のどの曲が入っているかは、開いて見るまで分かりません。そこでこのデータベースでは、映像の中の1曲1曲を整理して、見たい場面へまっすぐ行けるようにしました。
      </p>

      <h2 style={s.h2}>見られる映像</h2>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.75rem" }}>
        <li><strong>ダイジェスト映像</strong> … Songs で曲を開き、歌ったメンバーの欄を開いて<N n={3} />「▶ 公式映像」を押すと、その曲の頭から再生できます。</li>
        <li><strong>ハロ！ステ</strong> … 1曲あたり3〜6分の歌唱を、曲の頭から見られます。夏の7月12日 中野・8月23日 中野・9月5日 八王子と、秋の10月12日 日本武道館の、あわせて{n.halo}の歌唱があります。Songs で<N n={1} />曲を開くと、<N n={2} />歌ったメンバーの欄に出ます。</li>
      </ul>
      <SongFig />
      <PlayCountHere tool="the-ballad" ids={["play"]} lead="どちらの映像も、" more />

      <h2 style={s.h2}>数字で見る The Ballad</h2>
      <p style={s.p}>このデータベースに入れた秋の公演で、メンバーが歌い継いだ曲の数字です。</p>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 1rem" }}>
        <li style={stat}><span>公演</span><span style={statNum}>{n.shows}公演</span></li>
        <li style={stat}><span>会場</span><span style={{ ...statNum, whiteSpace: "normal" }}><span style={{ whiteSpace: "nowrap" }}>{n.venues}会場</span><wbr /><span style={{ whiteSpace: "nowrap" }}>（{n.prefs}都道府県）</span></span></li>
        <li style={stat}><span>歌ったメンバー</span><span style={statNum}>{n.soloMembers}人</span></li>
        <li style={stat}><span>歌われた曲（重複なし）</span><span style={statNum}>{n.soloSongCount}曲</span></li>
        <li style={stat}><span>原曲のアーティスト</span><span style={statNum}>{n.artists}組</span></li>
        <li style={stat}><span>歌われた回数（全公演の合計）</span><span style={statNum}>{n.solo}回</span></li>
        <li style={stat}><span>映像で曲の頭から見られる所</span><span style={statNum}>{n.scenes}か所</span></li>
      </ul>
      <p style={s.p}>その中で、歌われた回数が多かった5曲は次のとおりです。</p>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.75rem", listStyle: "disc" }}>
        {n.topSolo.map((t) => (
          <li key={t.song + t.artist}>{t.count}回　{t.song}（{t.artist}）</li>
        ))}
      </ul>

      <h2 style={s.h2}>使い方</h2>
      <TabsFig />
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.75rem" }}>
        <li><N n={4} /><strong>Songs</strong> … 曲名や原曲のアーティストから探せます。同じ曲が何回歌われたかが分かり、<N n={9} />「聴き比べ」で<N n={10} />別の公演の歌唱に切り替えながら聴けます。<CompareFig /></li>
        <li><N n={5} /><strong>Members</strong> … メンバーごとに、歌った曲が並びます。</li>
        <li><N n={6} /><strong>Shows</strong> … 公演ごとに、歌われた曲が、歌われた順に並びます。</li>
        <li><N n={7} /><strong>Mine</strong> … 行った公演に<N n={11} />印を付けると、それらの公演で聴いた曲をまとめて振り返れます。印はこの端末の中にだけ残り、ログインは要りません。<MineFig /></li>
        <li><N n={8} /><strong>Omake</strong> … Summer COVERS のスタジオ映像{n.studio}本と、歌唱順抽選会の舞台裏の映像{n.chusen}本があります。クイズ<N n={12} />「どの公演のふるさと？」は、{n.shows}公演のうち{n.furusato}公演で全員が歌った「ふるさと」を使い、ダイジェストに入っている{n.furusatoClips}公演分の映像から、どの公演かを<N n={13} />3択で当てます。<QuizFig /></li>
      </ul>
      <PlayCountHere tool="the-ballad" ids={["compare", "omake", "quiz"]} lead="「聴き比べ」・Omake の映像・クイズの映像も、" />
      <p style={s.p}>
        再生が始まった所が曲の頭とずれていた時は、映像の下の<N n={14} />「⚠ 再生がおかしい」から知らせてください。
      </p>
      <ReportFig />

      <h2 style={s.h2}>データの出どころ</h2>
      <p style={s.p}>
        公演ごとの曲と歌った人は、ファンの有志がまとめたセットリストの表をもとにしています。
        映像は、ハロプロの公式 YouTube で公開されているものを、そのまま埋め込んで再生しています。このサイトは映像を持っていません。
      </p>

      <PlayCountSection tool="the-ballad" />

      <h2 style={s.h2}>関連するページ</h2>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 2rem" }}>
        <li><Link to="/the-ballad" style={footLink}>The Balladデータベースを開く</Link></li>
        <li><Link to="/" style={footLink}>hop-up-tools のトップ</Link></li>
      </ul>

      <p style={{ ...s.note, color: SUB, marginTop: "2.5rem" }}>
        非公式のファンツールです。株式会社アップフロントグループとは関係がありません。
      </p>
    </main></div>
  );
}
