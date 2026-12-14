/**
 * 棚の計器（DBWATCHmain の最後に呼ばれる・10分ごとに1行）
 *
 * 2026-12-13 に Supabase から「Disk IO Budget を使い切りそう」の注意メールが来た。
 * 管理画面のグラフでしか見られない床置き（Swap）とディスクの出し入れを、時刻つきの数字で残す。
 *
 * 記録先は倉庫（Supabase）ではなく SHEET_ID のスプレッドシート。倉庫に書くと、測ること自体がディスクの出し入れを増やすため。
 * 読めなかった回も、HTTP の番号だけの行を必ず書く（行が無い＝見張りそのものが動いていない、と分けるため）。
 * 返事の本文と鍵は、ログにもシートにも書かない。
 *
 * 使うスクリプトプロパティ: SUPABASE_URL / SUPABASE_SERVICE_KEY / SUPABASE_ACCESS_TOKEN / SHEET_ID（既存）と DBGAUGE_FAILS（この台本が自分で書く）
 *
 * 罠:
 * - 指標の pswpin・pswpout とディスクの量は、機械が起きてからの累計。10分の量は前の行との引き算で出す。再起動で 0 に戻る
 * - pswpin・pswpout の単位はバイトでなくページ（1ページ 4096 バイトとして計算）
 * - 新しい種類の GAS の部品を足すと権限の承認が要り、承認まで全部のトリガーが止まる。ここでは既に使っている部品だけを使う
 *   （部品の名前は注釈にも書かない。注釈の中の物も権限を求めることがある、と公式の説明にあるため）
 * - トリガーの持ち時間は、同じ Google アカウントの全部の台本を合わせて1日90分。通信は待ち時間を決めないと6分待つので、計器の通信には timeoutSeconds を付ける。
 *   続けて届かない時は1時間に1回、権限が無いと断られた時は、計器は1時間に1回、アクセスの記録は1日に1回だけ試す
 * - 2026-12-14 の最初の回で、計器は無料枠のまま読めた。アクセスの記録は 403（合言葉に読む権限が無い）。
 *   代わりに、計器の中にある「データの窓口が通行証を確かめた回数」の累計の差を、窓口に来た回数として使う
 * - 計器の口は、公式の料金表では無料枠に「含まれない」とある（公式のブログでは「全部のプロジェクトで使える」）。読めなくなっても不思議はない
 */

var DBGAUGE_SHEET = '棚の計器';
var DBGAUGE_NAMES_SHEET = '棚の計器_項目';
var DBGAUGE_PAGE_BYTES = 4096;
var DBGAUGE_MAX_ROWS = 20000; // 約4か月分。超えたら古い方から外す
var DBGAUGE_LOG_LAG_MS = 60 * 1000; // アクセスの記録が届くまでの待ち
var DBGAUGE_FAILS_PROP = 'DBGAUGE_FAILS'; // 続けて書けなかった回数と、最後に始めた時刻
var DBGAUGE_TIMEOUT_S = 15;
var DBGAUGE_LATE_MS = 60 * 1000; // 見張りがここまで長引いた回は、通信をせずに行だけ書く

// 来た回数の手がかりになる累計。1つ目を「窓口に来た回数」に使い、残りは突き合わせ用にそのまま残す
var DBGAUGE_VISITS = ['pgrst_jwt_cache_requests_total', 'supabase_usage_metrics_user_queries_total', 'pg_stat_database_xact_commit_total', 'postgresql_restarts_total'];
var DBGAUGE_DISKS_COL = 'ディスクごとの累計[読みB,書きB,読み回数,書き回数]';
var DBGAUGE_VISITS_COL = '来た回数の手がかりの累計';

var DBGAUGE_HEADER = [
  '時刻', '前の行からの分', '床置きの量MB', '床置きへ出したMB', '床置きから戻したMB',
  'ディスク読みMB', 'ディスク書きMB', 'ディスクの回数', '空いている机MB', '窓口に来た回数',
  'アクセス件数(時刻の1分前まで)', 'うち自動確認', 'うち写しの控え室', 'うち失敗(500番台)',
  '印', '棚の返事ms', '計器の返事', '計器ms', '計器の文字数', 'アクセス記録の返事', 'アクセス記録ms',
  '書く直前までのms', '記録時刻(数)', 'アクセスの区切り(数)', '累計pswpin', '累計pswpout', '起動時刻(数)', DBGAUGE_DISKS_COL, DBGAUGE_VISITS_COL,
];

/**
 * DBWATCHmain から呼ぶ入口。計器が倒れても外へは出さない。
 * 始める前に1つ数え、書けたら 0 に戻す（6分で打ち切られた回は後始末が動かないので、先に数えておかないと分からない）。
 * 3回続けて書けなければ1通だけ知らせ、その後は1時間に1回だけ試す
 */
function dbGaugeRun_(probe, startedAt) {
  var props = PropertiesService.getScriptProperties();
  var f = dbGaugeJson_(props.getProperty(DBGAUGE_FAILS_PROP));
  var fails = Number(f.n) || 0;
  var now = Date.now();
  var save = function (n, at, told) { props.setProperty(DBGAUGE_FAILS_PROP, JSON.stringify({ n: n, at: at, told: told })); };
  if (fails >= 3) {
    if (!f.told) {
      save(fails, f.at, true);
      dbwatchNotify_('[hop-up-tools] 倉庫の計器が書けなくなっています',
        '倉庫（Supabase）の床置きとディスクの量を残す計器が、3回続けてスプレッドシートに書けませんでした。\n' +
        '倉庫が止まった時の見張りは、計器とは別に動いています。この後は1時間に1回だけ試します。急ぎではありません。\n');
    }
    if (now - f.at < 55 * 60 * 1000) return;
  }
  save(fails + 1, now, !!f.told);
  try {
    dbGaugeRecord_(probe, startedAt);
    save(0, now, false);
  } catch (e) {
    Logger.log('[DBGAUGE] 書けなかった: ' + String(e && e.message || e).slice(0, 200));
  }
}

/** 1行を書く。probe は見張りの問い合わせの結果（無ければ見張りが途中で倒れた）。startedAt は見張りが始まった時刻 */
function dbGaugeRecord_(probe, startedAt) {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SHEET_ID');
  if (!sheetId) { Logger.log('[DBGAUGE] SHEET_ID 未設定'); return; }
  var now = Date.now();

  var ss;
  try {
    ss = SpreadsheetApp.openById(sheetId);
  } catch (e) {
    Utilities.sleep(5000);
    ss = SpreadsheetApp.openById(sheetId);
  }
  var sheet = ss.getSheetByName(DBGAUGE_SHEET);
  // 列の並びを変えた版が来たら、前のタブは名前を変えて残し、新しいタブに書き始める（黙って列がずれるのを防ぐ）
  if (sheet && dbGaugeOtherShape_(sheet)) {
    sheet.setName(DBGAUGE_SHEET + '_' + Utilities.formatDate(new Date(now), 'Asia/Tokyo', 'yyyyMMdd-HHmmss') + 'まで');
    sheet = null;
  }
  if (!sheet) sheet = ss.insertSheet(DBGAUGE_SHEET);
  // 用意が途中で倒れても次の回で続きができるように、毎回確かめる（新しいシートは26列しか無い）
  var lack = DBGAUGE_HEADER.length - sheet.getMaxColumns();
  if (lack > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), lack);
  if (sheet.getRange(1, 1).getValue() !== DBGAUGE_HEADER[0]) {
    if (sheet.getLastRow() > 0) sheet.insertRowBefore(1);
    sheet.getRange(1, 1, 1, DBGAUGE_HEADER.length).setValues([DBGAUGE_HEADER]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  var prev = dbGaugePrevious_(sheet);

  var skip = !(probe && probe.ok) ? '行かない' : now - startedAt > DBGAUGE_LATE_MS ? '見送り' : '';
  var rest = skip || dbGaugeRest_(prev.metricsTries, now, 1);
  var metrics = rest ? { code: rest, ms: '', size: '', sample: null, names: null } : dbGaugeMetrics_(props);
  var access = dbGaugeAccess_(props, prev.accessTo, now - DBGAUGE_LOG_LAG_MS, skip || dbGaugeRest_(prev.accessTries, now, 24));

  var row = dbGaugeRow_(now, probe, metrics, access, prev, Date.now() - now);
  var at = sheet.getLastRow() + 1;
  if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 500);
  try {
    sheet.getRange(at, 1, 1, row.length).setValues([row]);
    SpreadsheetApp.flush(); // 書き込みはためて後で行われる。ここで確定させないと、失敗が下の catch に来ない
  } catch (e) {
    // スプレッドシート側の一時的な不調。同じ行へ書き直すので二重にならない
    Utilities.sleep(5000);
    sheet.getRange(at, 1, 1, row.length).setValues([row]);
    SpreadsheetApp.flush();
  }
  if (at > DBGAUGE_MAX_ROWS) sheet.deleteRows(2, 1000);
  if (metrics.sample) dbGaugeWriteNames_(ss, metrics.names);
  Logger.log('[DBGAUGE] 計器 ' + metrics.code + ' / アクセス記録 ' + access.code);
}

/** 1行目が、今の版と違う並びの見出しか（見出しがまだ無いタブは、違う並びとは見ない） */
function dbGaugeOtherShape_(sheet) {
  var w = Math.min(sheet.getMaxColumns(), DBGAUGE_HEADER.length);
  var head = sheet.getRange(1, 1, 1, w).getValues()[0];
  if (head[0] !== DBGAUGE_HEADER[0]) return false;
  return w < DBGAUGE_HEADER.length || head.join('|') !== DBGAUGE_HEADER.join('|');
}

/** 前の行から、引き算に使う累計と、アクセスを数え終えた時刻を取る。失敗した行は飛ばして、値のある行までさかのぼる */
function dbGaugePrevious_(sheet) {
  var last = sheet.getLastRow();
  var out = { at: null, sample: null, sampleAt: null, accessTo: null, metricsTries: [], accessTries: [] };
  if (last < 2) return out;
  var n = Math.min(last - 1, 150);
  var values = sheet.getRange(last - n + 1, 1, n, DBGAUGE_HEADER.length).getValues();
  var c = {};
  for (var i = 0; i < DBGAUGE_HEADER.length; i++) c[DBGAUGE_HEADER[i]] = i;
  for (var r = values.length - 1; r >= 0; r--) {
    var v = values[r];
    var at = Number(v[c['記録時刻(数)']]);
    if (dbGaugeTried_(v[c['計器の返事']])) out.metricsTries.push({ at: at, code: String(v[c['計器の返事']]) });
    if (dbGaugeTried_(v[c['アクセス記録の返事']])) out.accessTries.push({ at: at, code: String(v[c['アクセス記録の返事']]) });
    if (out.at === null && v[c['記録時刻(数)']]) out.at = Number(v[c['記録時刻(数)']]);
    if (out.accessTo === null && v[c['アクセスの区切り(数)']]) out.accessTo = Number(v[c['アクセスの区切り(数)']]);
    var disks = v[c[DBGAUGE_DISKS_COL]];
    if (out.sample === null && (disks || v[c['累計pswpin']] !== '')) {
      out.sampleAt = at;
      out.sample = {
        pswpin: dbGaugeNum_(v[c['累計pswpin']]), pswpout: dbGaugeNum_(v[c['累計pswpout']]),
        boot: dbGaugeNum_(v[c['起動時刻(数)']]), disks: dbGaugeJson_(disks), visits: dbGaugeJson_(v[c[DBGAUGE_VISITS_COL]]),
      };
    }
  }
  return out;
}

function dbGaugeJson_(text) {
  try { return JSON.parse(text) || {}; } catch (e) { return {}; } // 人が表を触って壊しても、続きは書ける
}

function dbGaugeNum_(v) {
  return v === '' || v === null || v === undefined || !isFinite(v) ? null : Number(v);
}

/** 本当に通信した回か（通信をしなかった回の印は数えない） */
function dbGaugeTried_(code) {
  return ['', '行かない', '見送り', '休み', '合言葉なし'].indexOf(String(code)) < 0;
}

/** この回は通信を休むか。tries は新しい順の { at, code }。権限が無いと断られたら deniedHours 時間、3回続けて届かなければ1時間休む */
function dbGaugeRest_(tries, now, deniedHours) {
  if (!tries.length) return '';
  var since = now - tries[0].at;
  if (tries[0].code === '403' || tries[0].code === '401') return since < deniedHours * 60 * 60 * 1000 - 5 * 60 * 1000 ? '休み' : '';
  if (tries.length >= 3 && tries.slice(0, 3).every(function (t) { return t.code === '届かない'; })) return since < 55 * 60 * 1000 ? '休み' : '';
  return '';
}

/** 計器（Metrics API）を1回読む */
function dbGaugeMetrics_(props) {
  var key = props.getProperty('SUPABASE_SERVICE_KEY');
  var url = props.getProperty('SUPABASE_URL') + '/customer/v1/privileged/metrics';
  var basic = 'Basic ' + Utilities.base64Encode('service_role:' + key);
  var t0 = Date.now();
  try {
    var res = UrlFetchApp.fetch(url, { headers: { 'Authorization': basic }, muteHttpExceptions: true, timeoutSeconds: DBGAUGE_TIMEOUT_S });
    var code = String(res.getResponseCode());
    var ms = Date.now() - t0;
    var text = String(res.getContentText() || '');
    if (code !== '200') return { code: code, ms: ms, size: text.length, sample: null, names: null };
    var parsed = dbGaugeParse_(text);
    return { code: parsed.sample ? code + (parsed.missing.length ? ' 無い: ' + parsed.missing.join(' ') : '') : code + ' 項目なし', ms: ms, size: text.length, sample: parsed.sample, names: parsed.names };
  } catch (e) {
    return { code: '届かない', ms: Date.now() - t0, size: '', sample: null, names: null };
  }
}

/** 計器の返事（Prometheus の形の文字）から要る数だけ取り出す。names は項目の名前と行数の一覧 */
function dbGaugeParse_(text) {
  var names = {};
  var one = {};
  var disks = {};
  var visits = {};
  var ONE = {
    node_memory_SwapTotal_bytes: 1, node_memory_SwapFree_bytes: 1, node_memory_MemAvailable_bytes: 1,
    node_vmstat_pswpin: 1, node_vmstat_pswpout: 1, node_boot_time_seconds: 1,
  };
  var DISK = {
    node_disk_read_bytes_total: 0, node_disk_written_bytes_total: 1,
    node_disk_reads_completed_total: 2, node_disk_writes_completed_total: 3,
  };
  var lines = String(text || '').split('\n');
  for (var i = 0; i < lines.length; i++) {
    var m = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{.*\})?\s+(\S+)/.exec(lines[i]);
    if (!m) continue;
    names[m[1]] = (names[m[1]] || 0) + 1;
    if (ONE[m[1]]) one[m[1]] = Number(m[3]);
    if (DBGAUGE_VISITS.indexOf(m[1]) >= 0 && isFinite(m[3])) visits[m[1]] = (visits[m[1]] || 0) + Number(m[3]);
    if (DISK[m[1]] !== undefined) {
      var d = /[{,]device="([^"]*)"/.exec(m[2] || '');
      var dev = d ? d[1] : '?';
      if (!disks[dev]) disks[dev] = [0, 0, 0, 0];
      disks[dev][DISK[m[1]]] = Number(m[3]);
    }
  }
  var num = function (k) { return isFinite(one[k]) ? one[k] : null; };
  // 有る物だけ残し、無い物は名前を返す（1つ欠けただけで全部捨てない）
  var missing = Object.keys(ONE).filter(function (k) { return num(k) === null; });
  if (!Object.keys(disks).length) missing.push('node_disk');
  if (missing.length === Object.keys(ONE).length + 1) return { sample: null, names: names, missing: missing };
  var total = num('node_memory_SwapTotal_bytes');
  var free = num('node_memory_SwapFree_bytes');
  return {
    names: names, missing: missing,
    sample: {
      swapUsed: total !== null && free !== null ? total - free : null,
      memAvailable: num('node_memory_MemAvailable_bytes'),
      pswpin: num('node_vmstat_pswpin'), pswpout: num('node_vmstat_pswpout'), boot: num('node_boot_time_seconds'),
      disks: disks, visits: visits,
    },
  };
}

/**
 * 2回分の台ごとの累計から、その間の [読みB, 書きB, 回数] を出す。台ごとに引いてから足す（合計どうしを引くと、台が増減した時に嘘の量になる）。
 * 数えるのは本物の台だけ（Supabase 公式の表と同じ絞り方）。区画や論理の台まで足すと二重に数える
 */
function dbGaugeDiskDiff_(cur, old) {
  var real = function (o) {
    var all = Object.keys(o);
    var r = all.filter(function (d) { return /^([a-z]+|nvme[0-9]+n[0-9]+|mmcblk[0-9]+)$/.test(d); });
    return (r.length ? r : all).sort();
  };
  var now = real(cur);
  var out = { sum: null, back: false, changed: now.join() !== real(old).join() };
  now.forEach(function (d) {
    if (!old[d]) return;
    var v = cur[d].map(function (x, i) { return x - old[d][i]; });
    if (v.some(function (x) { return x < 0; })) out.back = true;
    var s = out.sum || [0, 0, 0];
    out.sum = [s[0] + v[0], s[1] + v[1], s[2] + v[2] + v[3]];
  });
  return out;
}

/**
 * 前の行からこの行までのアクセスの件数を、管理用の窓口の記録から数える。
 * 合言葉に記録を読む権限（Logs の読み取り）が無いと 403 が返り、件数の欄は空のまま番号だけ残る
 */
function dbGaugeAccess_(props, from, to, rest) {
  var token = props.getProperty('SUPABASE_ACCESS_TOKEN');
  var ref = dbwatchProjectRef_(props.getProperty('SUPABASE_URL'));
  // 長く止まっていた後は直近の10分だけ数える（窓口が受け付けるのは24時間分まで）
  if (!from || to - from > 6 * 60 * 60 * 1000 || from >= to) from = to - 10 * 60 * 1000;
  var out = { code: '', ms: '', from: from, to: to, total: '', auto: '', stock: '', failed: '' };
  if (rest) { out.code = rest; return out; }
  if (!token || !ref) { out.code = '合言葉なし'; return out; }
  var ua = "log_attributes['request.headers.user_agent']";
  var sql = 'select count() as total' // この窓口は count と丸括弧の中の星印を断る
    + ", countIf(" + ua + " like '%HeadlessChrome/%' or " + ua + " like '%iPhone OS 18_5 %Version/18.5 %') as auto"
    + ", countIf(" + ua + " like 'hop-db-stock/%') as stock"
    + ", countIf(toInt32OrZero(toString(log_attributes['response.status_code'])) >= 500) as failed"
    + " from logs where source = 'edge_logs'"
    + ' and timestamp >= fromUnixTimestamp64Milli(' + from + ') and timestamp < fromUnixTimestamp64Milli(' + to + ')';
  var url = 'https://api.supabase.com/v1/projects/' + ref + '/analytics/endpoints/logs'
    + '?sql=' + encodeURIComponent(sql)
    + '&iso_timestamp_start=' + encodeURIComponent(new Date(from - 60000).toISOString())
    + '&iso_timestamp_end=' + encodeURIComponent(new Date(to + 60000).toISOString());
  var t0 = Date.now();
  try {
    var res = UrlFetchApp.fetch(url, { headers: { 'Authorization': 'Bearer ' + token }, muteHttpExceptions: true, timeoutSeconds: DBGAUGE_TIMEOUT_S });
    out.code = String(res.getResponseCode());
    out.ms = Date.now() - t0;
    if (out.code !== '200') return out;
    var body = JSON.parse(res.getContentText());
    var r = body && body.result && body.result[0];
    var n = r ? [r.total, r.auto, r.stock, r.failed].map(dbGaugeNum_) : [null];
    // 数でない物が1つでもあれば書かない。区切りも進めないので、次の回が同じ所から数え直す
    if (body.error || n.indexOf(null) >= 0) { out.code = '200 数なし'; return out; }
    out.total = n[0]; out.auto = n[1]; out.stock = n[2]; out.failed = n[3];
  } catch (e) {
    out.code = out.code ? out.code + ' 読めない形' : '届かない';
    out.ms = Date.now() - t0;
  }
  return out;
}

/** 1行分の値を組み立てる（通信もシートも触らない） */
function dbGaugeRow_(now, probe, metrics, access, prev, spent) {
  var MB = 1048576;
  var mb = function (b) { return Math.round(b / MB * 10) / 10; };
  var marks = [];
  var gap = prev.at ? Math.round((now - prev.at) / 6000) / 10 : '';
  if (gap !== '' && gap > 15) marks.push('前の行から' + Math.round(gap) + '分空いた');
  if (!probe) marks.push('見張りが途中で倒れた');
  else if (!probe.ok) marks.push('棚の返事なし(' + ((/^HTTP (\d+)/.exec(probe.detail) || [])[1] || '届かない') + ')');

  if (access.total !== '' && access.to - access.from > 15 * 60000) marks.push('アクセスは' + Math.round((access.to - access.from) / 60000) + '分間の件数');

  var s = metrics.sample;
  var p = prev.sample;
  var diff = ['', '', '', '', ''];
  var came = '';
  if (s && p) {
    var has = function (k) { return s[k] !== null && p[k] !== null; };
    var disk = dbGaugeDiskDiff_(s.disks, p.disks);
    var restarted = disk.back || (has('boot') && Math.abs(s.boot - p.boot) > 60)
      || (has('pswpin') && s.pswpin < p.pswpin) || (has('pswpout') && s.pswpout < p.pswpout);
    if (restarted) {
      marks.push('棚が再起動した（差は出せない）');
    } else {
      if (has('pswpout')) diff[0] = mb((s.pswpout - p.pswpout) * DBGAUGE_PAGE_BYTES);
      if (has('pswpin')) diff[1] = mb((s.pswpin - p.pswpin) * DBGAUGE_PAGE_BYTES);
      if (disk.sum) { diff[2] = mb(disk.sum[0]); diff[3] = mb(disk.sum[1]); diff[4] = disk.sum[2]; }
      if (disk.changed) marks.push('ディスクの台が変わった（前にも有った台だけの量）');
      var V = DBGAUGE_VISITS[0];
      if (isFinite(s.visits[V]) && isFinite(p.visits[V])) {
        if (s.visits[V] >= p.visits[V]) came = s.visits[V] - p.visits[V];
        else marks.push('窓口が起き直した（来た回数は出せない）');
      }
      // 読めなかった回をはさむと、差は何回分かをまとめた量になる
      if (prev.sampleAt !== prev.at) marks.push('差は' + Math.round((now - prev.sampleAt) / 60000) + '分間の量');
    }
  }
  var val = function (v) { return v === null || v === undefined ? '' : v; };
  return [
    Utilities.formatDate(new Date(now), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss'), gap,
    s && s.swapUsed !== null ? mb(s.swapUsed) : '', diff[0], diff[1], diff[2], diff[3], diff[4], s && s.memAvailable !== null ? mb(s.memAvailable) : '', came,
    access.total, access.auto, access.stock, access.failed,
    marks.join('・'), probe ? probe.ms : '', metrics.code, metrics.ms, metrics.size, access.code, access.ms,
    spent, now, access.total === '' ? '' : access.to,
    s ? val(s.pswpin) : '', s ? val(s.pswpout) : '', s ? val(s.boot) : '', s && Object.keys(s.disks).length ? JSON.stringify(s.disks) : '',
    s && Object.keys(s.visits).length ? JSON.stringify(s.visits) : '',
  ];
}

/** 読めた項目の名前の一覧を、最初の1回だけ別のタブに残す（あとで計器に足す物を、推測でなく実物から選ぶため） */
function dbGaugeWriteNames_(ss, names) {
  var sheet = ss.getSheetByName(DBGAUGE_NAMES_SHEET) || ss.insertSheet(DBGAUGE_NAMES_SHEET);
  if (sheet.getLastRow() > 1) return;
  var rows = Object.keys(names).sort().map(function (k) { return [k, names[k]]; });
  var lack = rows.length + 1 - sheet.getMaxRows();
  if (lack > 0) sheet.insertRowsAfter(sheet.getMaxRows(), lack);
  sheet.getRange(1, 1, rows.length + 1, 2).setValues([['項目の名前', '行数']].concat(rows));
}
