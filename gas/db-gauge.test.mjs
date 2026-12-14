// 実行: node --test gas/db-gauge.test.mjs
// GAS の部品は作り物に差し替える。通信は一切しない。鍵は作り物の文字だけを使う。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const KEY = "sb_secret_TSUKURIMONO", TOKEN = "sbp_TSUKURIMONO";

function prom({ free = 600, pin = 10, pout = 20, rd = 1000, wr = 2000, boot = 1.79e9 } = {}) {
  return `# HELP node_memory_SwapTotal_bytes x
# TYPE node_memory_SwapTotal_bytes gauge
node_memory_SwapTotal_bytes{supabase_project_ref="abc",service_type="db"} 1.073741824e+09
node_memory_SwapFree_bytes{supabase_project_ref="abc"} ${free * 1048576}
node_memory_MemAvailable_bytes{supabase_project_ref="abc"} ${100 * 1048576}
node_vmstat_pswpin{supabase_project_ref="abc"} ${pin}
node_vmstat_pswpout{supabase_project_ref="abc"} ${pout}
node_boot_time_seconds{supabase_project_ref="abc"} ${boot}
node_disk_read_bytes_total{device="nvme0n1",supabase_project_ref="abc"} ${rd}
node_disk_read_bytes_total{device="nvme1n1",supabase_project_ref="abc"} ${rd}
node_disk_written_bytes_total{supabase_project_ref="abc",device="nvme0n1"} ${wr}
node_disk_written_bytes_total{supabase_project_ref="abc",device="nvme1n1"} ${wr}
node_disk_reads_completed_total{device="nvme0n1"} 5
node_disk_reads_completed_total{device="nvme1n1"} 5
node_disk_writes_completed_total{device="nvme0n1"} 7
node_disk_writes_completed_total{device="nvme1n1"} 7
`;
}

// 本物のシートと同じく、枠の外へ書くと倒れる
function makeSheet(name) {
  const s = { name, rows: 1000, cols: 26, cells: [] };
  return Object.assign(s, {
    getMaxRows: () => s.rows, getMaxColumns: () => s.cols,
    insertColumnsAfter: (_, n) => { s.cols += n; }, insertRowsAfter: (_, n) => { s.rows += n; },
    getLastRow: () => s.cells.length, setFrozenRows: () => {},
    deleteRows: (at, n) => { s.cells.splice(at - 1, n); s.rows -= n; },
    getRange: (r, c, h, w) => {
      if (r < 1 || h < 1 || r + h - 1 > s.rows || c + w - 1 > s.cols) throw new Error("範囲がシートの外");
      return {
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => s.cells[r - 1 + i]?.[c - 1 + j] ?? "")),
        setValues(v) {
          assert.equal(v.length, h); v.forEach((x) => assert.equal(x.length, w));
          v.forEach((x, i) => { s.cells[r - 1 + i] = x.slice(); });
          return { setFontWeight: () => {} };
        },
      };
    },
  });
}

function world(reply, { now = Date.UTC(2026, 11, 14, 8, 4, 27) } = {}) {
  const w = { now, logs: [], calls: [], mails: [], sheets: {}, sheetFail: 0, props: { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_KEY: KEY, SUPABASE_ACCESS_TOKEN: TOKEN, SHEET_ID: "sheet" } };
  const ss = { getSheetByName: (n) => w.sheets[n] ?? null, insertSheet: (n) => (w.sheets[n] = makeSheet(n)) };
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [w.now])); } static now() { return w.now; } }
  const box = {
    Date: FakeDate, Logger: { log: (m) => w.logs.push(String(m)) },
    Utilities: { sleep: (ms) => { w.now += ms; }, base64Encode: (s) => Buffer.from(s).toString("base64"), formatDate: (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 19).replace("T", " ").replaceAll("-", "/") },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => w.props[k] ?? null, setProperty: (k, v) => { w.props[k] = v; } }) },
    SpreadsheetApp: { openById: () => { if (w.sheetFail-- > 0) throw new Error("Service Spreadsheets failed"); return ss; } },
    UrlFetchApp: { fetch: (url, o) => { w.calls.push({ url, o }); w.now += 100; const r = reply(url, w); if (r instanceof Error) throw r; return { getResponseCode: () => r[0], getContentText: () => r[1] ?? "" }; } },
    MailApp: { sendEmail: (m) => w.mails.push(m) }, Session: { getEffectiveUser: () => ({ getEmail: () => "x@example.com" }) },
  };
  vm.createContext(box);
  for (const f of ["db-watch.js", "db-gauge.js"]) vm.runInContext(readFileSync(join(here, f), "utf8"), box, { filename: f });
  w.run = () => box.DBWATCHmain();
  w.box = box;
  w.row = (i = -1) => Object.fromEntries(w.sheets["棚の計器"].cells[0].map((h, j) => [h, w.sheets["棚の計器"].cells.slice(1).at(i)[j]]));
  w.count = () => w.sheets["棚の計器"].cells.length - 1;
  return w;
}
const route = (metrics, logs, probe = () => [200, "[]"]) => (url, w) => url.includes("/metrics") ? metrics(w) : url.includes("/analytics/") ? logs(w) : url.includes("/rest/v1/") ? probe(w) : [500, ""];
const logsOk = () => [200, JSON.stringify({ result: [{ total: 12, auto: 3, stock: 1, failed: 0 }] })];

test("1行目は量だけ、2行目から差が出る。ディスクは台ごとの合計", () => {
  let n = 0;
  const w = world(route(() => [200, n++ ? prom({ free: 500, pin: 266, pout: 532, rd: 1000 + 1048576, wr: 2000 + 2097152 }) : prom()], logsOk));
  w.run();
  let r = w.row();
  assert.equal(r["床置きの量MB"], 424); assert.equal(r["ディスク読みMB"], ""); assert.equal(r["累計読みB"], 2000); assert.equal(r["印"], "");
  assert.equal(w.sheets["棚の計器_項目"].cells.length, 11);
  w.now += 600e3; w.run(); r = w.row();
  assert.equal(r["床置きの量MB"], 524); assert.equal(r["床置きへ出したMB"], 2); assert.equal(r["床置きから戻したMB"], 1);
  assert.equal(r["ディスク読みMB"], 2); assert.equal(r["ディスク書きMB"], 4); assert.equal(r["アクセス件数"], 12); assert.equal(r["印"], "");
  assert.equal(r["前の行からの分"], 10);
});

test("アクセスの区間は前の行の続きから始まり、すき間も重なりも無い", () => {
  const w = world(route(() => [200, prom()], logsOk));
  w.run(); w.now += 600e3; w.run();
  const at = w.calls.filter((c) => c.url.includes("/logs")).map((c) => [...decodeURIComponent(c.url).matchAll(/Milli\((\d+)\)/g)].map((m) => +m[1]));
  assert.equal(at[0][1], at[1][0]);
  assert.equal(at[0][1] - at[0][0], 600e3);
});

test("計器が 403 でも行は残り、番号だけが入る。見張りは普段どおり", () => {
  const w = world(route(() => [403, "himitsu na honbun"], () => [403, "himitsu na honbun"]));
  w.run(); w.now += 600e3; w.run();
  assert.equal(w.count(), 2); assert.equal(w.row()["計器の返事"], "403"); assert.equal(w.row()["アクセス記録の返事"], "403"); assert.equal(w.row()["アクセス件数"], "");
  assert.equal(w.mails.length, 0);
});

test("鍵と返事の本文は、ログにもシートにも出ない", () => {
  const w = world(route(() => [403, "himitsu na honbun " + KEY], () => new Error("himitsu na honbun " + TOKEN)));
  w.run();
  const all = JSON.stringify([w.logs, Object.values(w.sheets).map((s) => s.cells)]);
  for (const x of [KEY, TOKEN, "himitsu", Buffer.from("service_role:" + KEY).toString("base64")]) assert.ok(!all.includes(x), x);
  assert.ok(!w.calls.some((c) => c.url.includes(KEY) || c.url.includes(TOKEN)));
});

test("棚が返事をしない時は計器を読みに行かず、行だけ残す。メールは前と同じ1通", () => {
  const w = world(route(() => [200, prom()], logsOk, () => [504, ""]));
  w.props.SUPABASE_ACCESS_TOKEN = "";
  w.run(); w.now += 600e3; w.run();
  assert.ok(!w.calls.some((c) => c.url.includes("/metrics")));
  assert.equal(w.count(), 2); assert.match(w.row()["印"], /棚の返事なし/); assert.equal(w.mails.length, 1);
});

test("見張りが倒れた時は、行を残したうえで元のエラーをそのまま出す", () => {
  const w = world(route(() => [200, prom()], logsOk, () => [504, ""]));
  w.props.SUPABASE_ACCESS_TOKEN = "";
  w.box.MailApp.sendEmail = () => { throw new Error("メールの上限"); };
  assert.throws(() => w.run(), /メールの上限/);
  assert.equal(w.count(), 1); assert.match(w.row()["印"], /途中で倒れた/);
});

test("シートが開けなくても見張りは倒れない。1回の不調なら書ける", () => {
  const w = world(route(() => [200, prom()], logsOk));
  w.sheetFail = 1; w.run(); assert.equal(w.count(), 1);
  w.sheetFail = 2; w.now += 600e3; w.run(); assert.equal(w.count(), 1);
  w.now += 600e3; w.sheetFail = 0; w.run();
  assert.match(w.row()["印"], /空いた/);
});

test("再起動で累計が戻ったら差を出さずに印を付ける", () => {
  let n = 0;
  const w = world(route(() => [200, n++ ? prom({ pin: 0, pout: 0, rd: 1, wr: 1, boot: 1.79e9 + 5000 }) : prom()], logsOk));
  w.run(); w.now += 600e3; w.run();
  assert.match(w.row()["印"], /再起動した/); assert.equal(w.row()["ディスク読みMB"], "");
});

test("読めない回をはさむと、差は何分間の量かが印に出る", () => {
  let n = 0;
  const w = world(route(() => (n++ === 1 ? [500, ""] : [200, prom({ rd: 1000 + n * 1048576 })]), logsOk));
  w.run(); w.now += 600e3; w.run(); w.now += 600e3; w.run();
  assert.match(w.row()["印"], /20分間の量/); assert.equal(w.row()["ディスク読みMB"], 4);
});

test("1000行を超えても書け、上限を超えたら古い方から外れる", () => {
  const w = world(route(() => [200, prom()], logsOk));
  w.run();
  const s = w.sheets["棚の計器"];
  while (s.cells.length < 1000) s.cells.push(s.cells[1].slice());
  w.now += 600e3; w.run(); assert.equal(w.count(), 1000);
  while (s.cells.length < 20000) s.cells.push(s.cells[1].slice());
  s.rows = 20000; w.now += 600e3; w.run();
  assert.equal(w.count(), 19000); assert.equal(s.cells[0][0], "時刻");
});

test("項目が1つも読めない返事は、値なしとして扱う", () => {
  const w = world(route(() => [200, "<html>login</html>"], logsOk));
  w.run();
  assert.equal(w.row()["計器の返事"], "200 項目なし"); assert.equal(w.row()["床置きの量MB"], "");
});
