/**
 * 返すページから、広告（Google AdSense）の読み込みの1行を外す。
 *
 * /youtube と /youtube/pickup は、YouTube から取った中身（動画の一覧と埋め込みの再生機）が主体のページ。
 * YouTube のデベロッパーポリシー III.G.1.d は、YouTube から取った中身を載せたページに広告を置くには
 * 「YouTube 以外の中身だけで広告に見合う値打ちがあること」を求めている。このページはそれに当たらない見込みなので、
 * 広告の読み込みそのものを載せない（Hop 決定 2026-11-29）。
 *
 * 玄関のファイル（index.html）の1行は残す。AdSense がサイトの持ち主を確かめる印に使っているため。
 * 外すのは、このページを直接開いた時に返す写しだけ。
 */

/** 広告の読み込みの script タグ（src に adsbygoogle を含む物）。前の空白と、直前の目印のコメントも一緒に外す */
const AD_SCRIPT = /\s*(?:<!--\s*Google AdSense\s*-->\s*)?<script\b[^>]*\bsrc=["'][^"']*adsbygoogle[^"']*["'][^>]*>\s*<\/script>/gi;

export function stripAdScript(html: string): string {
  return html.replace(AD_SCRIPT, "");
}

/** 返事の本文から広告の読み込みを外した、新しい返事を作る。HTML でない返事・失敗の返事はそのまま返す */
export async function withoutAds(res: Response): Promise<Response> {
  const type = res.headers.get("Content-Type") ?? "";
  if (!res.ok || !type.includes("text/html")) return res;
  const html = stripAdScript(await res.text());
  const headers = new Headers(res.headers);
  // 中身の長さと指紋は元のファイルの物なので外す（長さは返す時に付け直される）
  headers.delete("Content-Length");
  headers.delete("ETag");
  return new Response(html, { status: res.status, statusText: res.statusText, headers });
}
