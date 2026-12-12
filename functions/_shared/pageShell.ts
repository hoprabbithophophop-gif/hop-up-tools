/**
 * 受付係が返す入口のファイル（HTML）を取る。
 *
 * 組み立ての時に、住所ごとに入口のファイル（fc-ticket.html など）を作り、中にそのページの見出し・説明の文字を入れてある
 * （scripts/prerender/apply.mjs）。受付係がいつも /index.html を返すと、どのページにもトップページの文字が入ってしまうので、
 * まず「今来た住所」のファイルを取り、無ければ fallbackPath のファイルを返す。
 *
 * fallbackPath の既定は /app-shell（文字の入っていない入口）。/crossword/:id のように住所ごとのファイルが無いページに使う。
 * 直下に 404.html があるので、ファイルの無い住所を取ると 404 の返事が来る。それは使わずに fallbackPath へ回る。
 */
interface Assets {
  fetch(req: Request): Promise<Response>;
}

const isHtml = (res: Response) => res.ok && (res.headers.get('Content-Type') ?? '').includes('text/html');

/** 今来た住所の入口のファイル。無ければ null */
export async function ownPage(assets: Assets, url: URL): Promise<Response | null> {
  const own = await assets.fetch(new Request(new URL(url.pathname, url.origin).toString()));
  return isHtml(own) ? own : null;
}

export async function pageShell(assets: Assets, url: URL, fallbackPath = '/app-shell'): Promise<Response> {
  return (await ownPage(assets, url)) ?? assets.fetch(new Request(new URL(fallbackPath, url.origin).toString()));
}

/**
 * 「無い」と返す（番号 404）。中身は bodyPath の入口のファイル。
 * 既定の /404 は「ページが見つかりません」の文字入り（404.html）。画面はブラウザの中で今までどおり組み立てる。
 */
export async function notFound(assets: Assets, url: URL, bodyPath = '/404'): Promise<Response> {
  const res = await assets.fetch(new Request(new URL(bodyPath, url.origin).toString()));
  const headers = new Headers(res.headers);
  headers.delete('ETag');
  return new Response(res.body, { status: 404, headers });
}
