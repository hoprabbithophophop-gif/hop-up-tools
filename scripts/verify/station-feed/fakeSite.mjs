// 作り物の公式ページ・FCの日記一覧・アメブロの更新通知（形だけをまねた物。本物の文は1つも入れない）
export const DAY = 86400000;
export const iso = (d) => new Date(Date.now() + d * DAY + 9 * 3600000).toISOString().slice(0, 10);
export const SLUGS = ['morningmusume', 'angerme', 'juicejuice', 'tsubakifactory', 'beyooooonds', 'ochanorma', 'rosychronicle', 'helloprokenshusei'];
export const GROUPS = ['モーニング娘。', 'アンジュルム', 'Juice=Juice', 'つばきファクトリー', 'BEYOOOOONDS', 'OCHA NORMA', 'ロージークロニクル', 'ハロプロ研修生'];
export const person = (i) => `架空 花子${String.fromCharCode(0x4e00 + i)}`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
// Astro の埋め込みの包み方（0 = 値かオブジェクト、1 = 配列）
const wrap = (v) => {
  if (Array.isArray(v)) return [1, v.map(wrap)];
  if (v && typeof v === 'object') return [0, wrapAll(v)];
  return [0, v];
};
const wrapAll = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, wrap(x)]));

export function site() {
  const profiles = {};
  SLUGS.forEach((slug, i) => { profiles[i + 1] = { type: 'group', slug, nameJa: slug, sns: [{ link: `https://x.com/grp${i}` }, { link: `https://ameblo.jp/grp${i}/` }] }; });
  for (let i = 0; i < 32; i++) profiles[100 + i] = { type: 'member', slug: `m${i}`, nameJa: person(i), sns: i === 0 ? [{ link: 'https://www.instagram.com/solo.official/' }, { link: 'https://ameblo.jp/solo/' }] : [] };

  const item = (o) => ({ artistsSearch: [1], membersSearch: [], date: iso(1), schedule: { start: '21:00' }, category: 'TV', title: { content: '秘密の番組名' }, note: { content: '写してはいけない本文' }, link: { link: 'https://www.tv-tokyo.co.jp/x/' }, ...o });
  const items = [
    item({}), item({ date: iso(8) }), item({ date: iso(-3) }),
    item({ category: 'RADIO', title: { content: '知らない局の番組' }, link: { link: 'https://radio.invalid/' }, membersSearch: [100] }),
    item({ category: 'MAGAZINE', title: { content: '見本マガジン &amp; 2月号<br>' }, schedule: {}, link: {}, date: iso(0) }),
    item({ category: 'TICKET', title: { content: '春の公演 一般発売' }, link: { link: '/news/1/' }, artistsSearch: [1, 2, 3, 4, 5, 6, 7, 8] }),
    item({ category: 'EVENT', title: { content: 'シングル発売記念イベント' }, link: { link: 'javascript:alert(1)' } }),
    item({ category: 'EVENT', title: { content: 'ただのトーク出演' } }),
    item({ category: 'CONCERT', title: { content: '公演' } }),
    item({ category: 'NEWKIND' }),
    ...Array.from({ length: 120 }, (_, i) => item({ category: 'BIRTHDAY', title: { content: `b${i}` } })),
  ];

  const y = Number(iso(0).slice(0, 4));
  const props = esc(JSON.stringify(wrapAll({ versionDir: 'v123-abc', years: [String(y), String(y + 1)], allProfiles: profiles })));
  const entry = (id, n, title, d) => `<item><title><![CDATA[${title}]]></title><link>http://ameblo.jp/${id}/entry-${n}.html?frm_src=rss</link><description>写してはいけない本文</description><pubDate>${new Date(Date.now() + d * DAY).toUTCString()}</pubDate></item>`;
  const rss = (s) => `<rss><channel>${s}</channel></rss>`;
  const dot = (d) => iso(d).replace(/-/g, '.');
  const links = [
    ...SLUGS.map((_, i) => `<a href="https://x.com/grp${i}">x</a><a class="b" href="https://ameblo.jp/grp${i}/">b</a>`),
    '<a href="https://www.instagram.com/solo.official/">i</a><a href="https://ameblo.jp/solo/">s</a>',
    '<a href="https://x.com/intent/tweet">t</a><a href="https://www.tiktok.com/@somebody">k</a>',
  ];
  const pages = {
    'https://helloproject.com/schedule/': `<astro-island uid="1" props="${props}" client="load"></astro-island>`,
    [`https://helloproject.com/json/v123-abc/${y}_schedules.json`]: JSON.stringify({ items }),
    [`https://helloproject.com/json/v123-abc/${y + 1}_schedules.json`]: JSON.stringify({ items: [] }),
    'https://helloproject.com/link/': links.join(''),
    'https://www.upfc.jp/helloproject/artist/trcontents_list.php?@uid=KENSYUSEI&@rst=all': `<ul><li><span>${dot(-1)}</span><a href="trcontents.php?@uid=abc1">${person(3)}の日記</a></li><li><span>${dot(-60)}</span><a href="trcontents.php?@uid=old">x</a></li></ul>`,
    'https://rssblog.ameba.jp/solo/rss20.xml': rss(entry('solo', 1, 'ひみつの題名', -1)),
  };
  SLUGS.forEach((_, i) => {
    pages[`https://rssblog.ameba.jp/grp${i}/rss20.xml`] = rss(entry(`grp${i}`, 10 + i, `今日のこと ${person(i + 1)}`, -2) + entry(`grp${i}`, 90 + i, 'PR: 広告', -1) + entry('other', 5, 'よその記事', -1));
  });
  return pages;
}
