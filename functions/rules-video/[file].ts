/**
 * Cloudflare Pages Function: /rules-video/<動画>
 *
 * 決まりのページの動画を「途中の一部だけ」と頼まれた時に、その部分を 206 で返す。
 * 静的なファイルのままだと、部分の頼みにも全体を 200 で返す（2026-12-29 に確認用ページで確かめた）。
 * iPhone の動画の再生は、部分の頼みに応える事を前提にしている。
 * 動画でない物・読めない頼み方の時は、いつもの中身をそのまま返す。
 */
interface Ctx {
  request: Request;
  next: () => Promise<Response>;
}

export async function onRequest({ request, next }: Ctx): Promise<Response> {
  const res = await next();
  if (res.status !== 200 || !(res.headers.get('content-type') || '').startsWith('video/')) return res;
  const headers = new Headers(res.headers);
  headers.set('accept-ranges', 'bytes');
  const m = /^bytes=(\d*)-(\d*)$/.exec((request.headers.get('range') || '').trim());
  if (request.method !== 'GET' || !m || (!m[1] && !m[2])) return new Response(res.body, { status: 200, headers });

  const all = await res.arrayBuffer();
  const size = all.byteLength;
  // 「-500」は終わりの500バイト
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}`, 'accept-ranges': 'bytes' } });
  }
  headers.set('content-range', `bytes ${start}-${end}/${size}`);
  headers.set('content-length', String(end - start + 1));
  return new Response(all.slice(start, end + 1), { status: 206, headers });
}
