import AboutPage from "../../components/AboutPage";
import { s } from "../news/style";

// 推し転の説明のページ（/oshiten/about）。本文は【仮】。原稿が来たら差し替える。
// 特定の事務所やグループの名前は書かない。本文にリンクを足す時は、ページごと読み直す形（reloadDocument）にする（理由は AboutPage.tsx の outside）
export default function OshitenAboutPage() {
  return (
    <AboutPage tool="oshiten" name="推し転" path="/oshiten/" outside noAgency>
      <p style={s.p}>【仮】ここに、推し転の説明が入ります。</p>
    </AboutPage>
  );
}
