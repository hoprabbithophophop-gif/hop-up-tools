/**
 * Cloudflare Pages Function: ランキングだけを見る画面（/crossword/<問題番号>/ranking）
 * 直下に 404.html があるので、受付係のいない札つきの住所は 404 になる。決まりは _shared/crosswordSubPage.ts。
 */
import { crosswordSubPage } from '../../_shared/crosswordSubPage';

export const onRequest = crosswordSubPage;
