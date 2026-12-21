/**
 * Cloudflare Pages Function: ヒントだけを差し替える画面（/crossword/hints/<問題番号>）
 * 直下に 404.html があるので、受付係のいない札つきの住所は 404 になる。決まりは _shared/crosswordSubPage.ts。
 */
import { crosswordSubPage } from '../../_shared/crosswordSubPage';

export const onRequest = crosswordSubPage;
