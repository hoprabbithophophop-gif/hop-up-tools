/**
 * Cloudflare Pages Function: /oshiten/
 *
 * 推し転の共有の住所に「?c=th」などの印が付いている時だけ、リンクの見本の札（og:title など）を
 * その言葉の題名・説明・絵に差し替えて返す。
 * - 印が無い時・知らない印の時は、何も触らずにいつもの中身を返す（日本語の札のまま）
 * - 印は札だけに効く。遊ぶ画面の言葉は、今までどおり開いた人のスマホの設定で決まる（?lang= とは別）
 * - 途中で転んだ時も、いつもの中身を返す（遊びの入口を落とさない）
 */

import { formalUrl } from '../_shared/siteUrl';

interface Ctx {
  request: Request;
  next: () => Promise<Response>;
}

const CARD: Record<string, { title: string; desc: string }> = {
  th: {
    title: 'เกิดใหม่เป็นโอชิ (ชั่วคราว) เลยต้องใช้ความรู้โอตะ เอาตัวรอดจากงานส่งแฟนคลับ 300 คน',
    desc: 'สร้างขึ้นเพราะอยากลองสัมผัสงานส่งแฟนคลับจากมุมมองของไอดอล โบกมือให้คนที่มา และตอบคนที่เข้ามาคุย เล่นได้บนสมาร์ทโฟน',
  },
  ko: {
    title: '최애로 (잠시) 환생했으니 오타쿠 지식으로 배웅회 300명을 버텨 낸다',
    desc: '배웅회를 아이돌 시점에서 체험해 보고 싶어서 만들었어요. 와 준 사람에게 손을 흔들고, 말을 걸어 준 사람에게 대답해요. 스마트폰으로 놀 수 있어요.',
  },
  tw: {
    title: '轉生成推（暫時）後，用阿宅的知識撐過 300 人的送行會',
    desc: '因為想用偶像的視角體驗送行會而做的。對來的人揮手，回應跟你搭話的人。用手機就能玩。',
  },
  en: {
    title: "Temporarily reborn as my oshi, I'll survive a 300-person send-off event on otaku knowledge",
    desc: "I made this because I wanted to experience a send-off event from the idol's side. Wave to the fans who come by, and answer the ones who talk to you. Playable on your phone.",
  },
};

export async function onRequest(context: Ctx): Promise<Response> {
  const res = await context.next();
  try {
    const url = formalUrl(new URL(context.request.url));
    const c = url.searchParams.get('c') || '';
    const card = Object.prototype.hasOwnProperty.call(CARD, c) ? CARD[c] : null;
    if (!card || !res.ok || !(res.headers.get('content-type') || '').includes('text/html')) return res;
    const values: Record<string, string> = {
      'og:title': card.title,
      'og:description': card.desc,
      'og:image': `${url.origin}/ogp/oshiten-${c}.png`,
      'og:url': `${url.origin}/oshiten/?c=${c}`,
    };
    // 今ある札の中身だけを差し替える（足すと二重になり、先にある日本語の方が読まれるため）
    // @ts-ignore HTMLRewriter は Cloudflare の実行環境にある
    return new HTMLRewriter()
      .on('meta[property]', {
        element(el: { getAttribute(n: string): string | null; setAttribute(n: string, v: string): void }) {
          const k = el.getAttribute('property') || '';
          if (Object.prototype.hasOwnProperty.call(values, k)) el.setAttribute('content', values[k]);
        },
      })
      .transform(res);
  } catch {
    return res;
  }
}
