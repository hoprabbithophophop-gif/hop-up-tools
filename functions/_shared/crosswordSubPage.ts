/**
 * 問題の番号に付いた画面（ランキング /crossword/<番号>/ranking・ヒントの差し替え /crossword/hints/<番号>）の受付係の中身。
 *
 * 文字の入っていない入口（app-shell.html）を返し、中身は今までどおりブラウザの中で組み立てる。番号だけを正しく付ける:
 * - 番号の形でない・棚が「0件」と答えた（無い問題・隠された問題）→ 404
 * - それ以外（棚の失敗・時間切れ・カギが無い も含む）→ 200。実在の問題を 404 にしないため
 * /crossword/<番号>（functions/crossword/[id].ts）と同じ決まり。問題は公開用の鍵で読む（RLS が隠された問題を返さない）。
 */
import { notFound, pageShell } from './pageShell';
import pageMeta from '../../src/data/page-meta.json';

export interface CrosswordSubPageContext {
  request: Request;
  env: {
    ASSETS: { fetch(req: Request): Promise<Response> };
    VITE_SUPABASE_URL?: string;
    VITE_SUPABASE_ANON_KEY?: string;
  };
  params: { id?: string | string[] };
}

const ID_RE = /^[A-Za-z0-9_-]{8}$/;
/** 棚への問い合わせを待つ上限（ミリ秒） */
const LOOKUP_TIMEOUT_MS = 1500;

/** 棚が「その番号の問題は0件」とはっきり答えた時だけ true */
async function surelyMissing(env: CrosswordSubPageContext['env'], id: string): Promise<boolean> {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return false;
  try {
    const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/crossword_puzzles?id=eq.${id}&select=id&limit=1`, {
      headers: {
        apikey: env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const rows: unknown = await res.json();
    return Array.isArray(rows) && rows.length === 0;
  } catch {
    return false;
  }
}

export async function crosswordSubPage({ request, env, params }: CrosswordSubPageContext): Promise<Response> {
  const url = new URL(request.url);
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  if (!id || !ID_RE.test(id) || (await surelyMissing(env, id))) return notFound(env.ASSETS, url, '/app-shell');
  // 入口は全体の題名と説明文なので、道具の中の画面として、クロスワードの題名と説明文にする（Hop 決定 2026-12-16）
  const { title, description } = pageMeta.pages['/crossword'];
  // @ts-ignore HTMLRewriter は Cloudflare の実行環境にある
  return new HTMLRewriter()
    .on('title', { element(el: { setInnerContent(c: string): void }) { el.setInnerContent(title); } })
    .on('meta[name="description"]', { element(el: { setAttribute(n: string, v: string): void }) { el.setAttribute('content', description); } })
    .transform(await pageShell(env.ASSETS, url));
}
