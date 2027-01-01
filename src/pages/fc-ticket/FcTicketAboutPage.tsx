import { Link } from "react-router-dom";
import AboutPage from "../../components/AboutPage";
import { N, Shot } from "../../components/Shot";
import shots from "../../data/about-shots/fc-ticket.json";
import { s } from "../news/style";
import RulesVideo from "../rules/RulesVideo";

// 横の画面は低く、IMPORT と SYNC の番号が1枚に入らないので、横の時だけ2枚に分けて出す。切り替わる条件は src/components/shot.css と同じ
const ONLY = `.fc-only-l { display: none; }
@media screen and (orientation: landscape) and (max-height: 540px) and (min-width: 645.02px) { .fc-only-l { display: block; } .fc-not-l { display: none; } }
@media print { [data-shot="l"] .fc-only-l { display: block; } [data-shot="l"] .fc-not-l { display: none; } }`;

// FC 締切リマインダーの説明のページ（/fc-ticket/about）
export default function FcTicketAboutPage() {
  return (
    <AboutPage tool="fc-ticket" name="FC 締切リマインダー" path="/fc-ticket" official={{ href: "https://www.upfc.jp/helloproject/", label: "Hello! Projectオフィシャルファンクラブ（公式）" }}>
      <style>{ONLY}</style>
      <RulesVideo src="/howto-video/fc-ticket.mp4" poster="/howto-video/fc-ticket.jpg" label="使い方の動画。受付の期間を見て、行きたい公演の「気になる」を押し、締切を自分のカレンダーに入れる" auto={false} />
      <p style={s.p}>
        FC 締切リマインダーは、Hello! Projectオフィシャルファンクラブで受け付ける公演の申込締切と入金締切を一覧で確かめ、自分のカレンダーに入れられる非公式の道具です。申込と入金はこの道具ではできないので、公式のページで行い、正しい日時もそこで確かめてください。申込には、ファンクラブへの加入が必要です。画面は、一番下の<N n={1} />「CALENDAR」「IMPORT」「SYNC」のボタンで切り替えます。
      </p>

      <h2 style={s.h2}>締切を一覧で見る（CALENDAR）</h2>
      <p style={s.p}>
        最初に開く「CALENDAR」では、公演ごとの申込期間やグッズの販売期間が、<N n={2} />日付に沿った横のバーで並びます。左右に動かすと、前後の日付が見られます。<N n={3} />グループ名のボタンか<N n={4} />「表示をメンバーで絞る」の欄で、公演を絞り込めます。
      </p>
      <Shot tool="fc-ticket" id="calendar" data={shots.calendar} cap="CALENDAR を開いた画面" alt="公演ごとの横のバーが、上に並ぶ日付に沿って伸びています。バーの上に、図の3のグループ名のボタンと、図の4の「表示をメンバーで絞る」の欄があります。図の2が日付、図の5が申込期間のバーです。一番下に、図の1の「CALENDAR」「IMPORT」「SYNC」の3つのボタンがあります。" />
      <p style={s.p}>
        <N n={5} />申込期間のバーを押すと、<N n={6} />申込締切のほか、分かる公演では入金締切や当落確認の日時も出ます。公式のお知らせに入金締切の時刻が無い時は、23:59 と出ます。<N n={7} />「申込ページを開く →」を押すと、公式のページが開きます。
      </p>
      <Shot tool="fc-ticket" id="bar" data={shots.bar} cap="申込期間のバーを押した画面" alt="押したバーのそばに小さな枠が出て、公演名と、申込開始・申込締切・入金締切・当落確認の日時が並んでいます。図の6が申込締切の日時、図の7が枠の一番下の「申込ページを開く →」です。" />
      <p style={s.p}>
        日付を押すと、その日の締切や公演がバーの下に並びます。<N n={8} />「カレンダーに追加」から<N n={9} />「Google カレンダー」「Yahoo! カレンダー」「Apple / その他」のどれかを選ぶと、その1件だけを入れられます。「Apple / その他」では、カレンダー用のファイルが保存されます。
      </p>
      <Shot tool="fc-ticket" id="day" data={shots.day} cap="日付を押し、「カレンダーに追加」を押した画面" alt={{
        p: "バーの下に、選んだ日の締切が1件出ています。図の8の「カレンダーに追加」の上に、図の9の「Google カレンダー」「Yahoo! カレンダー」「Apple / その他」が開いています。",
        l: "選んだ日の締切が1件出ています。図の8の「カレンダーに追加」は締切の右にあり、その下に、図の9の「Google カレンダー」「Yahoo! カレンダー」「Apple / その他」が開いています。",
        d: "バーの下に、選んだ日の締切が1件出ています。図の8の「カレンダーに追加」は締切の右にあり、その上に、図の9の「Google カレンダー」「Yahoo! カレンダー」「Apple / その他」が開いています。",
      }} />

      <h2 style={s.h2}>公演に印を付ける</h2>
      <p style={s.p}>
        「CALENDAR」を下へ進むと「気になる公演」の一覧があり、グループ名のボタンと公演名の検索で探せます。<N n={10} />「気になる」を押すと、申込締切をカレンダーに入れるかどうかを選ぶ欄が出ます。
      </p>
      <p style={s.p}>
        申し込んだ公演は<N n={11} />「申込んだ」、入金が済んだ公演は<N n={12} />「入金した」を押して印を付けます。どちらも自分用の印で、押しても申込や入金は済みません。<N n={13} />「申込取消」は「申込んだ」の印を外すボタンで、公式への申込は取り消されません。
      </p>
      <Shot tool="fc-ticket" id="watchlist" data={shots.watchlist} cap="「気になる公演」で、1つの公演の「申込んだ」を押した画面" alt="一番上が「申込んだ」を押した公演で、右に、図の12の「入金した」と、図の13の「申込取消」が縦に並んでいます。その下の、まだ押していない公演には、左に図の10の「気になる」、右に図の11の「申込んだ」があります。" />

      <h2 style={s.h2}>申込状況を貼り付ける（IMPORT）</h2>
      <div className="fc-only-l">
        <Shot tool="fc-ticket" id="import-l1" data={shots["import-l1"]} cap="IMPORT の画面" alt="申込状況の文字を貼り付けた所です。図の14が貼り付ける欄、図の16が欄の上の「?」です。" />
      </div>
      <p style={s.p}>
        「IMPORT」は、申し込んだ公演の締切をまとめて調べる画面です。ファンクラブのマイページにある「チケット申込状況」の文字をコピーして<N n={14} />欄に貼り付け、<N n={15} />「締切を確認」を押します。コピーする範囲は、<N n={16} />「?」を押すと絵で確かめられます。
      </p>
      <div className="fc-not-l">
        <Shot tool="fc-ticket" id="import" data={shots.import} cap="IMPORT の画面" alt="申込状況の文字を貼り付けた所です。図の14が貼り付ける欄、図の16が欄の上の「?」、図の15が下の「締切を確認」です。" />
      </div>
      <div className="fc-only-l">
        <Shot tool="fc-ticket" id="import-l2" data={shots["import-l2"]} cap="IMPORT を下へスクロールした画面" alt="貼り付ける欄の下に、図の15の「締切を確認」があります。" />
      </div>
      <p style={s.p}>
        見つかった公演ごとに、<N n={17} />申込締切・入金締切・公演の日時が並び、ここからも1件ずつカレンダーに入れられます。データに無い公演や、締切がすべて終わった公演は「NOT FOUND」に並びます。貼り直す時は<N n={18} />「再入力（貼り直す）」を押します。
      </p>
      <Shot tool="fc-ticket" id="result" data={shots.result} cap="「締切を確認」を押した後の画面" alt="見つかった公演の名前の下に締切が並び、図の17のように日時が大きく出ています。図の18の「再入力（貼り直す）」は、画面の上の方にあります。" />
      <p style={s.p}>
        「CALENDAR」の上の方の「自分の公演のみ」を押すと、バーが、印を付けた公演と「IMPORT」で見つかった公演だけになります。
      </p>

      <h2 style={s.h2}>カレンダーアプリに同期する（SYNC）</h2>
      <p style={s.p}>
        「SYNC」では、選んだ予定をまとめてカレンダーアプリに送るための「同期用URL」を作れます。1件ずつ入れた予定と違い、後から変わった締切も自動で反映されますが、カレンダーに出るまでの時間は、アプリと端末の設定で変わります。
      </p>
      <p style={s.p}>
        「気になる」の印を付けた公演と「IMPORT」で見つかった公演が、「配信する予定」に並びます。<N n={19} />グループ名のボタンを押すか、メンバーを名前で検索して登録すると、関係する公演も加わります。
      </p>
      <div className="fc-only-l">
        <Shot tool="fc-ticket" id="sync-l1" data={shots["sync-l1"]} cap="SYNC の画面" alt="「メンバー・グループの登録」の下に、図の19のグループ名のボタンが並び、登録したグループは黒くなっています。" />
      </div>
      <p style={s.p}>
        カレンダーに入るのは、<N n={20} />チェックの付いた予定だけです。初めから付いていない予定もあるので、入れたい予定には付け、いらない予定からは外してください。2回以上ある公演は、行く回に自分でチェックを付けるか、<N n={21} />「全通」を押してすべての回に付けます。
      </p>
      <div className="fc-not-l">
        <Shot tool="fc-ticket" id="sync" data={shots.sync} cap="SYNC の画面" alt="上に、図の19のグループ名のボタンが並び、登録したグループは黒くなっています。その下の「配信する予定」には、公演ごとに締切や公演の日時が並び、行の左に図の20のチェックがあります。公演名の右が図の21の「全通」です。" />
      </div>
      <div className="fc-only-l">
        <Shot tool="fc-ticket" id="sync-l2" data={shots["sync-l2"]} cap="SYNC を下へスクロールした画面" alt="「配信する予定」に、公演ごとに締切や公演の日時が並び、行の左に図の20のチェックがあります。公演名の右が図の21の「全通」です。" />
      </div>
      <p style={s.p}>
        「公演の通知」では、公演の何時間前に知らせるかを選べます。この通知が届くのは、「入金した」の印を付けた公演と、「IMPORT」で当選か入金済と分かった公演だけです。開場の時刻が分かる公演では、開場から数えます。同じ日に2部以上ある時は、最初の公演にだけ通知します。1つの公演だけ変えたい時は、一覧の「通知:」から変えます。
      </p>
      <p style={s.p}>
        予定を選んだら、画面の下の方の「同期用URL」の欄で「URLを発行する」を押し、続けて出る<N n={22} />「カレンダーに追加」からカレンダーアプリに登録します。端末ごとのしかたは、画面で次のように案内しています。
      </p>
      <ul style={{ listStyle: "disc", paddingLeft: "1.25rem", margin: "0 0 0.8rem" }}>
        <li><strong>iPhone:</strong> 締切前の通知を受け取るには、登録する時に「通知を削除」をオフにします。</li>
        <li><strong>パソコン:</strong> Google カレンダーの「他のカレンダー」の横の「＋」から「URLで追加」を選び、<N n={23} />「URLをコピー」でコピーした同期用URLを貼り付けます。</li>
      </ul>
      <Shot tool="fc-ticket" id="url" data={shots.url} cap="発行した後の「同期用URL」の欄の画面" alt="図の22の「カレンダーに追加」が黒く大きいボタンで出ています。その下に、図の23の「URLをコピー」があります。" />
      <ul style={{ listStyle: "disc", paddingLeft: "1.25rem", margin: "0 0 0.8rem" }}>
        <li><strong>Android:</strong> 同期用URLの代わりに「GOOGLEカレンダーに追加」の一覧が出ます。「追加」を押し、開いた Google カレンダーの画面で保存して、1件ずつ入れます。通知は Google カレンダーの設定に従い、後から締切が変わっても予定は自動では直りません。自動で直したい時は、一覧の下の「パソコンで同期用URLを登録する」を押して「URLを発行する」に進み、同期用URLをパソコンの Google カレンダーに登録します。</li>
      </ul>
      <p style={s.p}>
        発行した後に「気になる」を押した公演は、これからの締切が自動で同期に入ります。1件ずつの「カレンダーに追加」は、多くの予定で「同期で届いています」か「同期に入れる」に替わります。先に1件ずつ入れた予定は、同期した予定と2つ並ぶことがあります。その時は、1件ずつ入れた方をカレンダーアプリで消してください。
      </p>
      <p style={s.p}>
        登録したグループやメンバーの新しい締切は、「SYNC」を開いた時に加わるので、同期した後もときどき開いてください。
      </p>
      <p style={s.p}>
        同期用URLを知っている人は、選んだ予定や当選・入金済みの公演を見たり、同期用URLを使えなくしたりできます。ほかの人には渡さないでください。使うのをやめる時は、「URLを無効化」を押し、カレンダーアプリに登録した分も削除します。
      </p>

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        この道具へのログインは要りません。印や選んだ予定、貼り付けた文字は、使っている端末の中に残ります。
      </p>
      <p style={s.p}>
        別の端末へ移す時は、「SYNC」の下の方にある「バックアップ」の「ファイルに書き出す」で作ったファイルを、移す先の端末の「ファイルから読み込む」で選びます。その端末にあった記録は、ファイルの内容に置き換わります。2台で使うと、片方で同期に足した公演が消えることがあるので、移した後は元の端末でこの道具を使わないでください。
      </p>
      <p style={s.p}>
        ファイルには貼り付けた文字と同期用URLも入るので、人に渡さないでください。
      </p>
      <p style={s.p}>
        貼り付けた文字は、サーバーに送られません。同期用URLを発行した時は、選んだ予定、当選・入金済みの公演、「気になる」の印、通知と保持期限の設定がサーバーに保存されます。登録したグループやメンバーの一覧は送りません。詳しくは<Link to="/privacy" style={s.link}>プライバシーポリシー</Link>に書いています。
      </p>
    </AboutPage>
  );
}
