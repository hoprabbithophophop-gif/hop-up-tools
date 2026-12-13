import { useMemo } from "react";
import { Link } from "react-router-dom";
import { SHOWS, SETLIST, VIDEO_LINKS, findVideo, haloVideos } from "@/data/the-ballad";
import haloRaw from "@/data/the-ballad/halostation.json";
import furusatoRaw from "@/data/the-ballad/furusato.json";
import omakeRaw from "@/data/the-ballad/omake.json";
import omakeChusenRaw from "@/data/the-ballad/omakeChusen.json";
import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N, Shot } from "../../components/Shot";
import shots from "../../data/about-shots/the-ballad.json";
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
const stat: React.CSSProperties = { display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: "1rem", padding: "0.4rem 0.6rem", marginBottom: "0.2rem", background: "#fff" };
const statNum: React.CSSProperties = { fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

// 番号と、すぐ後ろの「 の間で行を変えない
const together: React.CSSProperties = { whiteSpace: "nowrap" };
const quizAlt = "上に映像、その下に「Q 1 / 10」がある。その下に、図の14の答えの候補の公演が、日と会場と出演メンバー付きで並ぶ。";

export default function TheBalladAboutPage() {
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
      ensemble: SETLIST.length - solo.length,
      all: SETLIST.length,
      soloSongCount: soloSongs.length,
      soloSongsWithVideo: new Set(
        solo.filter((e) => findVideo(e.showNo, e.member, e.songCore) || haloVideos(e.member, e.songCore).length > 0).map((e) => `${e.songCore}\u0000${e.artist}`)
      ).size,
      soloMembers: new Set(solo.flatMap((e) => e.member.split(" × "))).size,
      artists: new Set(solo.map((e) => e.artist)).size,
      videos: new Set(VIDEO_LINKS.map((v) => v.videoId)).size,
      // 昼と夜の2公演で1本の映像は、同じ所が2公演に付いているので、1か所と数える
      scenes: new Set(VIDEO_LINKS.filter((v) => !isEnsemble(v.member)).map((v) => `${v.videoId}|${v.startSec}`)).size,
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
    <AboutPage tool="the-ballad" name="The Balladデータベース" path="/the-ballad">
      <p style={s.p}>
        The Balladデータベースでは、2020年の秋に開かれた「Hello! Project 2020 〜The Ballad〜」でメンバーが歌い継いだ曲を、曲・メンバー・公演のどれからでも探せます。秋の公演でメンバーが歌い継いだ{n.soloSongCount}曲のうち{n.soloSongsWithVideo}曲は、ハロプロの公式 YouTube の映像で見られます。
      </p>

      <h2 style={s.h2}>The Ballad とは</h2>
      <p style={s.p}>
        このデータベースが扱う The Ballad は、2020年{n.first}から{n.last}まで開かれた秋の公演です。メンバーがほかのアーティストの曲を歌い継ぎ、出演メンバーと曲は公演によって違いました。12月2日の日本武道館は、このデータベースに入れていません。
      </p>
      <p style={s.p}>
        同じ年の夏には「Hello! Project 2020 Summer COVERS 〜The Ballad〜」が開かれました。夏の公演は、このデータベースの公演の一覧には入っていませんが、歌唱の一部は、ハロプロの公式 YouTube チャンネル「ハロ！ステ」の映像で見られます。Summer COVERS で披露された曲の一部は、スタジオで録った映像をハロプロの公式 YouTube が公開していて、データベースの画面の上の Omake から見られます。
      </p>

      <h2 style={s.h2}>作った理由</h2>
      <p style={s.p}>
        ハロプロの公式 YouTube の1つ、<a href="https://www.youtube.com/channel/UCjXGuJZhvCwBSl7dwUJDJdg" target="_blank" rel="noopener noreferrer" style={s.link}>アップフロントチャンネル</a>には、秋の公演の一部を抜き出したダイジェスト映像が{n.videos}本あります。1本には1公演分、または同じ日の2公演分の曲が入っています。このデータベースでは、映像の中の1曲1曲を整理して、見たい場面へまっすぐ行けるようにしました。
      </p>

      <h2 style={s.h2}>使い方</h2>
      <p style={s.p}>画面の上の5つのタブで、見る物を切り替えます。</p>
      <Shot tool="the-ballad" id="tabs" data={shots["tabs"]} cap="データベースを開いた画面" alt="検索の欄の下に、左から図の1のSongs、図の2のMembers、図の3のShows、図の4のMine、図の5のOmakeのタブが並ぶ。その下に曲の一覧が続く。" />
      <ul style={{ listStyle: "disc", paddingLeft: "1.25rem", margin: "0 0 0.8rem" }}>
        <li><N n={1} /><strong>Songs</strong> … 曲名や原曲のアーティストから探せます。同じ曲が何回歌われたかも分かります。</li>
        <li><N n={2} /><strong>Members</strong> … メンバーごとに、1人で歌った曲が並びます。</li>
        <li><N n={3} /><strong>Shows</strong> … 公演ごとに、歌われた曲が、歌われた順に並びます。</li>
        <li><N n={4} /><strong>Mine</strong> … 自分が行った公演で聴いた曲が並びます。全員で歌った曲は入りません。</li>
        <li><N n={5} /><strong>Omake</strong> … Summer COVERS などの映像と、クイズがあります。</li>
      </ul>

      <h2 style={s.h2}>映像を見る</h2>
      <p style={s.p}>
        Songs で<N n={6} />曲を開くと、歌ったメンバーが並びます。ダイジェスト映像が2本以上ある曲には、<span style={together}><N n={7} />「聴</span>き比べ」のボタンも出ます。<N n={8} />メンバーの欄を開いて<span style={together}><N n={9} />「▶</span> 公式映像」を押すと、ダイジェスト映像を、その曲の箇所から再生できます。Members・Shows・Mine で曲が出る所にも、映像があれば同じボタンが出ます。
      </p>
      <Shot tool="the-ballad" id="song" data={shots["song"]} cap="Songs で曲を開き、メンバーの欄も開いた画面" alt="図の6の曲の行の下に、図の7の「聴き比べ」のボタンと、図の8の歌ったメンバーの行がある。メンバーの行の下には公演の日と会場が並び、映像のある公演には図の9の「公式映像」のボタンが付いている。" />
      <p style={s.p}>
        メンバーの欄には、「ハロ！ステ」の映像も出ます。映像があるのは、夏の公演では7月12日と8月23日の中野、9月5日の八王子、秋の公演では10月12日の日本武道館で、あわせて{n.halo}の歌唱があります。
      </p>
      <PlayCountHere tool="the-ballad" ids={["play"]} lead="どちらの映像も、" more />
      <p style={s.p}>
        「聴き比べ」を押すと、ダイジェスト映像のある歌唱が並びます。「ハロ！ステ」の映像は入りません。<N n={10} />別の行を押すと、その公演の歌唱に切り替わります。横向きのスマートフォンでは一覧が画面の外に出るので、縦向きで使います。
      </p>
      <Shot tool="the-ballad" id="compare" data={shots["compare"]} cap="「聴き比べ」を押した後の画面" alt="上に映像、その下に再生中のメンバーの名前と公演の日がある。「タップで再生 / 切り替え」の下に歌唱の一覧が並び、一番上の行に「再生中」と出ている。その下の別の行が図の10で、押すと切り替わる。" />
      <p style={s.p}>
        再生が始まった所が曲の頭とずれていた時は、映像の下の<span style={together}><N n={11} />「⚠</span> 再生がおかしい」から知らせてください。「聴き比べ」の画面では、一覧の下の「⚠ 再生がおかしい時はこちら」を押します。横向きのスマートフォンではどちらのボタンも画面の外に出るので、縦向きで押します。選んだ症状・書いた説明・動画の情報・ブラウザの種類が、名前なしでサーバーに送られます。詳しくは<Link to="/privacy" style={s.link}>プライバシーポリシー</Link>に書いています。
      </p>
      <Shot tool="the-ballad" id="report" data={shots["report"]} cap="「▶ 公式映像」を押した後の画面" alt="上にメンバーの名前・曲名・公演の日と会場、右上に閉じる×、その下に映像がある。映像の右下に、図の11の「再生がおかしい」のボタンがある。" />

      <h2 style={s.h2}>行った公演を振り返る</h2>
      <p style={s.p}>
        Mine で、行った公演に<N n={12} />印を付けます。「参戦した公演を選ぶ」の見出しを押して一覧を閉じると、それらの公演で聴いた曲がまとめて出ます。印はこの端末の中にだけ残り、ログインは要りません。
      </p>
      <Shot tool="the-ballad" id="mine" data={shots["mine"]} cap="Mine で公演の一覧を開いた画面" alt="「参戦した公演を選ぶ」の下に、公演の日と会場と出演メンバーが縦に並ぶ。行の左に四角があり、図の12の行には印が付いている。" />

      <h2 style={s.h2}>Omake の映像とクイズ</h2>
      <p style={s.p}>
        Omake には、Summer COVERS のスタジオ映像{n.studio}本と、歌う順番を決める「歌唱順抽選会」の舞台裏の映像{n.chusen}本があります。
      </p>
      <p style={s.p}>
        一番下にあるクイズ<span style={together}><N n={13} />「ど</span>の公演のふるさと？」は、{n.shows}公演のうち{n.furusato}公演で歌われたモーニング娘。の曲「ふるさと」を使います。
      </p>
      <Shot tool="the-ballad" id="omake" data={shots["omake"]} cap="Omake の一番下の画面" alt="歌唱順抽選会の映像の一覧の下に、図の13の「どの公演のふるさと？」がある。" />
      <p style={s.p}>
        「スタート」を押すと、ダイジェストに入っている{n.furusatoClips}公演分の映像から出題され、どの公演かを<N n={14} />3択で当てます。
      </p>
      <Shot tool="the-ballad" id="quiz" data={shots["quiz"]} cap="「スタート」を押した後の画面" alt={{ p: quizAlt, l: "上に映像がある。映像の下を下へスクロールすると、図の14の答えの候補の公演が、日と会場付きで1つずつ出る。", d: quizAlt }} />
      <PlayCountHere tool="the-ballad" ids={["compare", "omake", "quiz"]} lead="「聴き比べ」・Omake の映像・クイズの映像も、" />

      <h2 style={s.h2}>数字で見る The Ballad</h2>
      <p style={s.p}>このデータベースに入れた秋の公演で、メンバーが歌い継いだ曲の数字です。「ふるさと」のように全員で歌った曲は入れていません。データベースの画面の上に出る{n.all}曲は、メンバーが歌い継いだ{n.solo}回に、全員で歌った{n.ensemble}回を足した数です。</p>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 1rem" }}>
        <li style={stat}><span>公演</span><span style={statNum}>{n.shows}公演</span></li>
        <li style={stat}><span>会場</span><span style={{ ...statNum, whiteSpace: "normal" }}><span style={{ whiteSpace: "nowrap" }}>{n.venues}会場</span><wbr /><span style={{ display: "inline-block" }}>（{n.prefs}都道府県）</span></span></li>
        <li style={stat}><span>歌ったメンバー</span><span style={statNum}>{n.soloMembers}人</span></li>
        <li style={stat}><span>歌われた曲（重複なし）</span><span style={statNum}>{n.soloSongCount}曲</span></li>
        <li style={stat}><span>原曲のアーティスト</span><span style={statNum}>{n.artists}組</span></li>
        <li style={stat}><span>歌われた回数（全公演の合計）</span><span style={statNum}>{n.solo}回</span></li>
        <li style={stat}><span>ダイジェスト映像で見られる所</span><span style={statNum}>{n.scenes}か所</span></li>
      </ul>
      <p style={s.p}>歌われた回数が多かった5曲は次のとおりです。</p>
      <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.8rem", listStyle: "disc" }}>
        {n.topSolo.map((t) => (
          <li key={t.song + t.artist}>{t.count}回　{t.song}（{t.artist}）</li>
        ))}
      </ul>

      <h2 style={s.h2}>データの出どころ</h2>
      <p style={s.p}>
        公演ごとの曲と歌った人は、有志がまとめたセットリストをもとにしています。映像は、ハロプロの公式 YouTube で公開されているものを、そのまま埋め込んで再生しています。このサイトは映像を持っていません。
      </p>
    </AboutPage>
  );
}
