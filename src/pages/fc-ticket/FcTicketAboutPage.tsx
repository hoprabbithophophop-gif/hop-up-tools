import AboutPage from "../../components/AboutPage";
import { s } from "../news/style";

// FC 締切リマインダーの説明のページ（/fc-ticket/about）。本文は【仮】。原稿が来たら差し替える
export default function FcTicketAboutPage() {
  return (
    <AboutPage tool="fc-ticket" name="FC 締切リマインダー" path="/fc-ticket">
      <p style={s.p}>【仮】ここに、FC 締切リマインダーの説明が入ります。</p>
    </AboutPage>
  );
}
