// 試しの土台: 手元の小さな倉庫（PGlite）と、作り物のページだけにつながる集める係
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { GROUPS, person, site } from './fakeSite.mjs';

const lib = (p) => import(new URL(`node_modules/@electric-sql/pglite/dist/${p}`, pathToFileURL(`${process.argv.at(-1)}/`)).href);
const { PGlite } = await lib('index.js');
const { pgcrypto } = await lib('contrib/pgcrypto.js');
export const sql = (f) => readFileSync(new URL(`../../../supabase/migrations/${f}`, import.meta.url), 'utf8');

export let db, pages, calls, told;
export const status = {};
let handle, KEY;
const KEYQ = "select key from station_keys where name='collect'";
export const name = (i) => person(i).replace(' ', '');

async function fakeRest(url, init) {
  const p = new URL(url).pathname.replace('/rest/v1/', '');
  const reply = (v) => new Response(JSON.stringify(v ?? null), { status: 200 });
  if (p === 'hello_members') return reply(Array.from({ length: 32 }, (_, i) => ({ name: name(i), group_name: GROUPS[i % 8] })));
  if (p === 'station_keys') return reply((await db.query(KEYQ)).rows);
  const fn = /^rpc\/(\w+)$/.exec(p)?.[1];
  assert.ok(fn, `知らない読み書き: ${p}`);
  const a = JSON.parse(init.body);
  const names = Object.keys(a);
  const list = names.map((n, i) => `${n} => $${i + 1}${/rows|prune|accounts|shape/.test(n) ? '::jsonb' : ''}`).join(',');
  try {
    const r = await db.query(`select ${fn}(${list}) as v`, names.map((n) => (a[n] && typeof a[n] === 'object' ? JSON.stringify(a[n]) : a[n])));
    return reply(r.rows[0]?.v);
  } catch (e) {
    return new Response(JSON.stringify({ message: e.message }), { status: 400 });
  }
}

export async function boot() {
  const settings = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'dummy', STATION_GAP_MS: '1', DISCORD_WEBHOOK_URL: 'https://discord.test/h' };
  globalThis.Deno = { env: new Map(Object.entries(settings)), serve: () => {} };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://db.test/')) return fakeRest(url, init);
    if (url.startsWith('https://discord.test/')) { if (status.discord) return new Response('', { status: status.discord }); told.push(JSON.parse(init.body).content); return new Response(''); }
    calls.push(url);
    if (status[url]?.to) return new Response(null, { status: 302, headers: { location: status[url].to } });
    if (status[url]?.cut) return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('<rss>')); c.error(new Error('切れた')); } }));
    if (status[url]) return new Response('', { status: status[url] });
    return url in pages ? new Response(pages[url]) : new Response('', { status: 404 });
  };
  ({ handle } = await import('../../../supabase/functions/station-collect/index.ts'));
}
export async function fresh() {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec('create schema extensions; create extension pgcrypto schema extensions; create role anon; create role authenticated; create role service_role;');
  await db.exec(sql('20270101010000_station_feed.sql'));
  KEY = (await db.query(KEYQ)).rows[0].key;
  await db.query("select station_stop('blog', false)"); // アメブロは止めた状態で始まる（扱いが決まるまで）
  pages = site(); clear(); calls = []; told = [];
}
export const clear = () => { for (const k of Object.keys(status)) delete status[k]; };
export const remake = () => { pages = site(); };
export const forget = () => { calls.length = 0; };
export const run = async (job, q = '', key = KEY) => {
  const r = await handle(new Request(`https://f.test/?job=${job}${q}`, { method: 'POST', headers: { 'x-station-key': key } }));
  return { code: r.status, ...(await r.json()) };
};
export const feed = async () => (await db.query('select station_feed() v')).rows[0].v;
export const schedKey = () => Object.keys(pages).find((u) => /_schedules/.test(u));

