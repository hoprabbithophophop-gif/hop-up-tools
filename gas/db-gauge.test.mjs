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

function prom({ free = 600, pin = 10, pout = 20, rd = 1000, wr = 2000, boot = 1.79e9, came = 700 } = {}) {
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
pgrst_jwt_cache_requests_total{service_type="postgrest"} ${came}
pg_stat_database_xact_commit_total{supabase_project_ref="abc"} 90
`;
}

// 本物のシートと同じく、枠の外へ書くと倒れる
function makeSheet(name) {
  const s = { name, rows: 1000, cols: 26, cells: [] };
  return Object.assign(s, {
    getMaxRows: () => s.rows, getMaxColumns: () => s.cols,
    insertColumnsAfter: (_, n) => { s.cols += n; }, insertRowsAfter: (_, n) => { s.rows += n; },
    getLastRow: () => s.cells.length, setName: (n) => { const w = s.home; delete w.sheets[s.name]; s.name = n; w.sheets[n] = s; }, setFrozenRows: () => {},
    deleteRows: (at, n) => { s.cells.splice(at - 1, n); s.rows -= n; },
    insertRowBefore: () => { s.cells.unshift([]); s.rows += 1; },
    getRange: (r, c, h = 1, w = 1) => {
      if (r < 1 || h < 1 || r + h - 1 > s.rows || c + w - 1 > s.cols) throw new Error("範囲がシートの外");
      return {
        getValue: () => s.cells[r - 1]?.[c - 1] ?? "",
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
  const w = { now, logs: [], calls: [], mails: [], sheets: {}, sheetFail: 0, flushFail: 0, props: { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_KEY: KEY, SUPABASE_ACCESS_TOKEN: TOKEN, SHEET_ID: "sheet" } };
  const ss = { getSheetByName: (n) => w.sheets[n] ?? null, insertSheet: (n) => { if (w.sheets[n]) throw new Error('同じ名前のタブ'); w.sheets[n] = makeSheet(n); w.sheets[n].home = w; return w.sheets[n]; } };
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [w.now])); } static now() { return w.now; } }
  const box = {
    Date: FakeDate, Logger: { log: (m) => w.logs.push(String(m)) },
    Utilities: { sleep: (ms) => { w.now += ms; }, base64Encode: (s) => Buffer.from(s).toString("base64"), formatDate: (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 19).replace("T", " ").replaceAll("-", "/") },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => w.props[k] ?? null, setProperty: (k, v) => { w.props[k] = v; } }) },
    SpreadsheetApp: { flush: () => { w.flushed = (w.flushed || 0) + 1; if (w.flushFail-- > 0) throw new Error("確定で失敗"); }, openById: () => { if (w.sheetFail-- > 0) throw new Error("Service Spreadsheets failed"); return ss; } },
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
  assert.equal(r["床置きの量MB"], 424); assert.equal(r["ディスク読みMB"], ""); assert.equal(r["印"], "");
  assert.equal(w.sheets["棚の計器_項目"].cells.length, 13);
  w.now += 600e3; w.run(); r = w.row();
  assert.equal(r["床置きの量MB"], 524); assert.equal(r["床置きへ出したMB"], 2); assert.equal(r["床置きから戻したMB"], 1);
  assert.equal(r["ディスク読みMB"], 2); assert.equal(r["ディスク書きMB"], 4); assert.equal(r["アクセス件数(時刻の1分前まで)"], 12); assert.equal(r["印"], "");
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
  assert.equal(w.count(), 2); assert.equal(w.row(0)["計器の返事"], "403"); assert.equal(w.row(0)["アクセス記録の返事"], "403"); assert.equal(w.row(0)["アクセス件数(時刻の1分前まで)"], "");
  assert.equal(w.row()["計器の返事"], "休み"); assert.equal(w.row()["アクセス記録の返事"], "休み");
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

test("断られ続ける時、1日に試すのは計器が24回前後、アクセスの記録が1回。行は144行そろう", () => {
  const w = world(route(() => [401, ""], () => [403, ""]));
  for (let i = 0; i < 144; i++) { w.run(); w.now = Date.UTC(2026, 11, 14, 8, 4, 27) + (i + 1) * 600e3; }
  const n = (s) => w.calls.filter((c) => c.url.includes(s)).length;
  assert.equal(w.count(), 144); assert.equal(n("/metrics"), 24); assert.equal(n("/analytics/"), 1);
  w.run(); assert.equal(n("/analytics/"), 2);
});

test("届かない時は3回試したら1時間に1回。通信には必ず待ち時間の上限が付く", () => {
  const w = world(route((x) => { x.now += 15000; return new Error("timeout"); }, (x) => { x.now += 15000; return new Error("timeout"); }));
  for (let i = 0; i < 144; i++) { w.now = Date.UTC(2026, 11, 14, 8, 4, 27) + i * 600e3; w.run(); }
  const g = w.calls.filter((c) => /metrics|analytics/.test(c.url));
  assert.ok(g.length <= 2 * 28, String(g.length)); assert.ok(g.every((c) => c.o.timeoutSeconds === 15)); assert.equal(w.count(), 144);
});

test("見張りが60秒を超えた回は、計器の通信をせずに行だけ書く", () => {
  const w = world(route(() => [200, prom()], logsOk, (x) => { x.now += 61000; return [200, "[]"]; }));
  w.run();
  assert.equal(w.row()["計器の返事"], "見送り"); assert.ok(!w.calls.some((c) => /metrics|analytics/.test(c.url)));
});

test("最初のタブ作りが途中で倒れても、次の回で用意の続きができる", () => {
  const w = world(route(() => [200, prom()], logsOk));
  const s = makeSheet("棚の計器"); w.sheets["棚の計器"] = s; w.sheets["棚の計器_項目"] = makeSheet("棚の計器_項目");
  const org = s.insertColumnsAfter; let bad = 1; s.insertColumnsAfter = (...a) => { if (bad-- > 0) throw new Error("不調"); org(...a); };
  w.run(); assert.equal(s.cells.length, 0);
  w.now += 600e3; w.run();
  assert.equal(w.count(), 1); assert.equal(s.cells[0][0], "時刻"); assert.equal(w.sheets["棚の計器_項目"].cells[0][0], "項目の名前");
});

test("確定で1回失敗しても、同じ行に書き直して二重にならない", () => {
  const w = world(route(() => [200, prom()], logsOk));
  w.flushFail = 1; w.run(); assert.equal(w.count(), 1);
});

test("論理の台と区画は合計に入れず、ディスクごとの累計には残す", () => {
  const w = world(route(() => [200, prom() + 'node_disk_read_bytes_total{device="dm-0"} 99999\nnode_disk_read_bytes_total{device="nvme0n1p1"} 99999\n'], logsOk));
  w.run();
  w.now += 600e3; w.run();
  assert.equal(w.row()["ディスク読みMB"], 0); assert.match(w.row()["ディスクごとの累計[読みB,書きB,読み回数,書き回数]"], /"dm-0":\[99999/);
});

test("棚が止まっている間はアクセスの記録も取りに行かず、戻ったら続きからまとめて数える", () => {
  let up = true;
  const w = world(route(() => [200, prom()], logsOk, () => (up ? [200, "[]"] : [504, ""])));
  w.props.SUPABASE_ACCESS_TOKEN = TOKEN;
  w.run(); up = false; w.now += 600e3; w.run(); w.now += 600e3; w.run(); up = true; w.now += 600e3; w.run();
  assert.equal(w.calls.filter((c) => c.url.includes("/analytics/")).length, 2);
  assert.match(w.row()["印"], /アクセスは3[0-9]分間の件数/); assert.match(w.row(1)["印"], /棚の返事なし\(504\)/);
});

test("項目が1つ欠けても、読めた物は残り、欠けた名前が出る", () => {
  const w = world(route(() => [200, prom().replace(/node_vmstat_pswpin.*\n/, "")], logsOk));
  w.run(); w.now += 600e3; w.run();
  assert.equal(w.row()["計器の返事"], "200 無い: node_vmstat_pswpin"); assert.equal(w.row()["床置きの量MB"], 424); assert.equal(w.row()["床置きへ出したMB"], 0); assert.equal(w.row()["床置きから戻したMB"], "");
});

test("ディスクの台が増減しても嘘の量を出さず、印が付く", () => {
  const add = 'node_disk_read_bytes_total{device="nvme2n1"} 52428800\n'; let n = 0;
  const w = world(route(() => [200, [prom(), prom({ rd: 1000 + 524288 }) + add, prom({ rd: 1000 + 524288 })][n++]], logsOk));
  w.run(); w.now += 600e3; w.run();
  assert.equal(w.row()["ディスク読みMB"], 1); assert.match(w.row()["印"], /台が変わった/);
  w.now += 600e3; w.run();
  assert.equal(w.row()["ディスク読みMB"], 0); assert.match(w.row()["印"], /台が変わった/); assert.ok(!/再起動/.test(w.row()["印"]));
});

test("アクセスの返事が数でない時は書かず、区切りも進めない", () => {
  let n = 0; const bad = [{ total: null, auto: 0, stock: 0, failed: 0 }, { zzz: 1 }];
  const w = world(route(() => [200, prom()], () => [200, JSON.stringify({ result: [n < 2 ? bad[n++] : { total: 5, auto: 0, stock: 0, failed: 0 }] })]));
  w.run(); w.now += 600e3; w.run();
  assert.equal(w.row()["アクセス記録の返事"], "200 数なし"); assert.equal(w.row()["アクセスの区切り(数)"], "");
  w.now += 600e3; w.run(); assert.equal(w.row()["アクセス件数(時刻の1分前まで)"], 5);
});

test("3回続けて書けない時だけ1通知らせ、1時間に1回に減らし、直ったら元に戻る", () => {
  const w = world(route(() => [200, prom()], logsOk));
  let tries = 0; const org = w.box.SpreadsheetApp.openById;
  w.box.SpreadsheetApp.openById = () => { tries++; throw new Error("不調"); };
  for (let i = 0; i < 144; i++) { w.now = Date.UTC(2026, 11, 14, 8, 4, 27) + i * 600e3; w.run(); }
  assert.equal(w.mails.length, 1); assert.ok(tries <= 2 * 28, String(tries));
  w.box.SpreadsheetApp.openById = org; w.now += 3600e3; w.run(); w.now += 600e3; w.run();
  assert.equal(w.count(), 2); assert.equal(JSON.parse(w.props.DBGAUGE_FAILS).n, 0); assert.equal(w.mails.length, 1);
});

test("6分で打ち切られた回も数えられ、続けば休みに入って1通届く", () => {
  const w = world(route(() => [200, prom()], logsOk));
  // 打ち切りは後始末を動かさずに終わるので、始めに残した数だけがある状態を作る
  w.props.DBGAUGE_FAILS = JSON.stringify({ n: 3, at: w.now - 600e3, told: false });
  w.run(); w.now += 600e3; w.run();
  assert.equal(w.mails.length, 1); assert.equal(w.sheets["棚の計器"], undefined);
  w.now += 3000e3; w.run(); assert.equal(w.count(), 1);
});

test("計器を始める前に、失敗の数を先に1つ増やしている", () => {
  const w = world(route(() => [200, prom()], logsOk)); let seen;
  const org = w.box.SpreadsheetApp.openById; w.box.SpreadsheetApp.openById = () => { seen = w.props.DBGAUGE_FAILS; return org(); };
  w.run(); assert.equal(JSON.parse(seen).n, 1);
});

test("見出しの書き込みだけ倒れた後も、次の回で見出しが1行目に入る", () => {
  const w = world(route(() => [200, prom()], logsOk));
  w.run(); w.sheets["棚の計器"].cells.shift(); w.now += 600e3; w.run();
  assert.equal(w.sheets["棚の計器"].cells[0][0], "時刻"); assert.equal(w.count(), 2);
});

test("列の数と見出しの数が合う", () => {
  const w = world(route(() => [200, prom()], logsOk)); w.run();
  const s = w.sheets["棚の計器"]; assert.equal(s.cells[0].length, s.cells[1].length); assert.ok(s.cells[1].every((v) => v !== undefined && !Number.isNaN(v)));
});

test("窓口に来た回数は累計の差。窓口だけ起き直した時は空にして印を付ける", () => {
  const came = [700, 742, 5, 9]; let n = 0;
  const w = world(route(() => [200, prom({ came: came[n++] })], () => [403, ""]));
  for (let i = 0; i < 4; i++) { w.run(); w.now += 600e3; }
  assert.deepEqual([0, 1, 2, 3].map((i) => w.row(i)["窓口に来た回数"]), ["", 42, "", 4]);
  assert.match(w.row(2)["印"], /窓口が起き直した/); assert.equal(w.row(2)["ディスク読みMB"], 0); assert.equal(w.row(3)["印"], "");
});

test("前の版の並びのタブは名前を変えて残り、新しいタブに書き始める。二度目は変えない", () => {
  const w = world(route(() => [200, prom()], logsOk));
  const old = w.box.SpreadsheetApp.openById().insertSheet("棚の計器");
  old.cols = 27; old.cells = [["時刻", "前の行からの分", "昔の列"], ["2026/12/14 17:24:30", "", 448.4]];
  w.run(); w.now += 600e3; w.run();
  const names = Object.keys(w.sheets); const kept = names.filter((n) => /^棚の計器_\d{4}.*まで$/.test(n));
  assert.equal(kept.length, 1); assert.equal(w.sheets[kept[0]].cells[1][2], 448.4); assert.equal(w.count(), 2);
});

test("前のタブの名前を変えた直後に倒れても、次の回で新しいタブができる", () => {
  const w = world(route(() => [200, prom()], logsOk)); const ss = w.box.SpreadsheetApp.openById();
  const old = ss.insertSheet("棚の計器"); old.cols = 27; old.cells = [["時刻", "昔の列"], ["x", 1]];
  const org = ss.insertSheet; ss.insertSheet = () => { throw new Error("不調"); };
  w.run(); ss.insertSheet = org; w.now += 600e3; w.run();
  assert.equal(w.count(), 1);
});
