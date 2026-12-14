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
 * 使うスクリプトプロパティ（全部既存）: SUPABASE_URL / SUPABASE_SERVICE_KEY / SUPABASE_ACCESS_TOKEN / SHEET_ID
 *
 * 罠:
 * - 指標の pswpin・pswpout とディスクの量は、機械が起きてからの累計。10分の量は前の行との引き算で出す。再起動で 0 に戻る
 * - pswpin・pswpout の単位はバイトでなくページ（1ページ 4096 バイトとして計算）
 * - 新しい GAS の部品（DriveApp など）を足すと権限の承認が要り、承認まで全部のトリガーが止まる。ここでは既に使っている部品だけを使う
 */

var DBGAUGE_SHEET = '棚の計器';
var DBGAUGE_NAMES_SHEET = '棚の計器_項目';
var DBGAUGE_PAGE_BYTES = 4096;
var DBGAUGE_MAX_ROWS = 20000; // 約4か月分。超えたら古い方から外す
var DBGAUGE_LOG_LAG_MS = 60 * 1000; // アクセスの記録が届くまでの待ち

var DBGAUGE_HEADER = [
  '時刻', '前の行からの分', '床置きの量MB', '床置きへ出したMB', '床置きから戻したMB',
  'ディスク読みMB', 'ディスク書きMB', 'ディスクの回数', '空いている机MB',
  'アクセス件数', 'うち自動確認', 'うち写しの控え室', 'うち失敗(500番台)',
  '印', '棚の返事ms', '計器の返事', '計器ms', 'アクセス記録の返事', 'アクセス記録ms',
  '記録時刻(数)', 'アクセスの区切り(数)', '累計pswpin', '累計pswpout', '累計読みB', '累計書きB', '累計回数', '起動時刻(数)', 'ディスクごとの累計',
];

/** 1行を書く。probe は見張りの問い合わせの結果（無ければ見張りが途中で倒れた） */
function dbGaugeRecord_(probe) {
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
  if (!sheet) {
    sheet = ss.insertSheet(DBGAUGE_SHEET);
    var lack = DBGAUGE_HEADER.length - sheet.getMaxColumns(); // 新しいシートは26列しか無い
    if (lack > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), lack);
    sheet.getRange(1, 1, 1, DBGAUGE_HEADER.length).setValues([DBGAUGE_HEADER]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  var prev = dbGaugePrevious_(sheet);

  // 棚が返事をしない時は計器も読みに行かない。待ち時間を指定できないので、GAS の1日の持ち時間を食う
  var up = !!(probe && probe.ok);
  var metrics = up ? dbGaugeMetrics_(props) : { code: '行かない', ms: '', sample: null, names: null };
  var access = dbGaugeAccess_(props, prev.accessTo, now - DBGAUGE_LOG_LAG_MS);

  var row = dbGaugeRow_(now, probe, metrics, access, prev);
  var at = sheet.getLastRow() + 1;
  if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 500);
  try {
    sheet.getRange(at, 1, 1, row.length).setValues([row]);
  } catch (e) {
    // スプレッドシート側の一時的な不調。同じ行へ書き直すので二重にならない
    Utilities.sleep(5000);
    sheet.getRange(at, 1, 1, row.length).setValues([row]);
  }
  if (at > DBGAUGE_MAX_ROWS) sheet.deleteRows(2, 1000);
  if (metrics.names) dbGaugeWriteNames_(ss, metrics.names);
  Logger.log('[DBGAUGE] 計器 ' + metrics.code + ' / アクセス記録 ' + access.code);
}

/** 前の行から、引き算に使う累計と、アクセスを数え終えた時刻を取る。失敗した行は飛ばして、値のある行までさかのぼる */
function dbGaugePrevious_(sheet) {
  var last = sheet.getLastRow();
  var out = { at: null, sample: null, sampleAt: null, accessTo: null };
  if (last < 2) return out;
  var n = Math.min(last - 1, 150);
  var values = sheet.getRange(last - n + 1, 1, n, DBGAUGE_HEADER.length).getValues();
  var c = {};
  for (var i = 0; i < DBGAUGE_HEADER.length; i++) c[DBGAUGE_HEADER[i]] = i;
  for (var r = values.length - 1; r >= 0; r--) {
    var v = values[r];
    if (out.at === null && v[c['記録時刻(数)']]) out.at = Number(v[c['記録時刻(数)']]);
    if (out.accessTo === null && v[c['アクセスの区切り(数)']]) out.accessTo = Number(v[c['アクセスの区切り(数)']]);
    if (out.sample === null && v[c['累計読みB']] !== '') {
      out.sampleAt = Number(v[c['記録時刻(数)']]);
      out.sample = {
        pswpin: Number(v[c['累計pswpin']]), pswpout: Number(v[c['累計pswpout']]),
        readBytes: Number(v[c['累計読みB']]), writtenBytes: Number(v[c['累計書きB']]),
        ops: Number(v[c['累計回数']]), boot: Number(v[c['起動時刻(数)']]) || null,
      };
    }
    if (out.at !== null && out.accessTo !== null && out.sample !== null) break;
  }
  return out;
}

/** 計器（Metrics API）を1回読む */
function dbGaugeMetrics_(props) {
  var key = props.getProperty('SUPABASE_SERVICE_KEY');
  var url = props.getProperty('SUPABASE_URL') + '/customer/v1/privileged/metrics';
  var basic = 'Basic ' + Utilities.base64Encode('service_role:' + key);
  var t0 = Date.now();
  try {
    var res = UrlFetchApp.fetch(url, { headers: { 'Authorization': basic }, muteHttpExceptions: true });
    var code = String(res.getResponseCode());
    var ms = Date.now() - t0;
    if (code !== '200') return { code: code, ms: ms, sample: null, names: null };
    var parsed = dbGaugeParse_(res.getContentText());
    return { code: parsed.sample ? code : code + ' 項目なし', ms: ms, sample: parsed.sample, names: parsed.names };
  } catch (e) {
    return { code: '届かない', ms: Date.now() - t0, sample: null, names: null };
  }
}

/** 計器の返事（Prometheus の形の文字）から要る数だけ取り出す。names は項目の名前と行数の一覧 */
function dbGaugeParse_(text) {
  var names = {};
  var one = {};
  var disks = {};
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
    if (DISK[m[1]] !== undefined) {
      var d = /[{,]device="([^"]*)"/.exec(m[2] || '');
      var dev = d ? d[1] : '?';
      if (!disks[dev]) disks[dev] = [0, 0, 0, 0];
      disks[dev][DISK[m[1]]] = Number(m[3]);
    }
  }
  var devs = Object.keys(disks).sort();
  var need = ['node_memory_SwapTotal_bytes', 'node_memory_SwapFree_bytes', 'node_vmstat_pswpin', 'node_vmstat_pswpout'];
  var ok = devs.length > 0 && need.every(function (k) { return isFinite(one[k]); });
  if (!ok) return { sample: null, names: names };
  var sum = [0, 0, 0, 0];
  devs.forEach(function (dev) { for (var j = 0; j < 4; j++) sum[j] += disks[dev][j]; });
  return {
    names: names,
    sample: {
      swapUsed: one.node_memory_SwapTotal_bytes - one.node_memory_SwapFree_bytes,
      memAvailable: isFinite(one.node_memory_MemAvailable_bytes) ? one.node_memory_MemAvailable_bytes : null,
      pswpin: one.node_vmstat_pswpin, pswpout: one.node_vmstat_pswpout,
      readBytes: sum[0], writtenBytes: sum[1], ops: sum[2] + sum[3],
      boot: isFinite(one.node_boot_time_seconds) ? one.node_boot_time_seconds : null,
      perDisk: devs.map(function (dev) { return dev + ' 読' + disks[dev][0] + ' 書' + disks[dev][1]; }).join(' / '),
    },
  };
}

/**
 * 前の行からこの行までのアクセスの件数を、管理用の窓口の記録から数える。
 * 合言葉に記録を読む権限（Logs の読み取り）が無いと 403 が返り、件数の欄は空のまま番号だけ残る
 */
function dbGaugeAccess_(props, from, to) {
  var token = props.getProperty('SUPABASE_ACCESS_TOKEN');
  var ref = dbwatchProjectRef_(props.getProperty('SUPABASE_URL'));
  // 長く止まっていた後は直近の10分だけ数える（窓口が受け付けるのは24時間分まで）
  if (!from || to - from > 6 * 60 * 60 * 1000 || from >= to) from = to - 10 * 60 * 1000;
  var out = { code: '', ms: '', from: from, to: to, total: '', auto: '', stock: '', failed: '' };
  if (!token || !ref) { out.code = '合言葉なし'; return out; }
  var ua = "log_attributes['request.headers.user_agent']";
  var sql = 'select count(*) as total'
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
    var res = UrlFetchApp.fetch(url, { headers: { 'Authorization': 'Bearer ' + token }, muteHttpExceptions: true });
    out.code = String(res.getResponseCode());
    out.ms = Date.now() - t0;
    if (out.code !== '200') return out;
    var body = JSON.parse(res.getContentText());
    var r = body && body.result && body.result[0];
    if (!r || body.error) { out.code = '200 数なし'; return out; }
    out.total = Number(r.total); out.auto = Number(r.auto); out.stock = Number(r.stock); out.failed = Number(r.failed);
  } catch (e) {
    out.code = out.code ? out.code + ' 読めない形' : '届かない';
    out.ms = Date.now() - t0;
  }
  return out;
}

/** 1行分の値を組み立てる（通信もシートも触らない） */
function dbGaugeRow_(now, probe, metrics, access, prev) {
  var MB = 1048576;
  var mb = function (b) { return Math.round(b / MB * 10) / 10; };
  var marks = [];
  var gap = prev.at ? Math.round((now - prev.at) / 6000) / 10 : '';
  if (gap !== '' && gap > 15) marks.push('前の行から' + Math.round(gap) + '分空いた');
  if (!probe) marks.push('見張りが途中で倒れた');
  else if (!probe.ok) marks.push('棚の返事なし');

  if (access.total !== '' && access.to - access.from > 15 * 60000) marks.push('アクセスは' + Math.round((access.to - access.from) / 60000) + '分間の件数');

  var s = metrics.sample;
  var diff = ['', '', '', '', ''];
  if (s && prev.sample) {
    var p = prev.sample;
    var restarted = (s.boot && p.boot && Math.abs(s.boot - p.boot) > 60)
      || s.pswpin < p.pswpin || s.pswpout < p.pswpout || s.readBytes < p.readBytes || s.writtenBytes < p.writtenBytes || s.ops < p.ops;
    if (restarted) {
      marks.push('棚が再起動した（差は出せない）');
    } else {
      diff = [
        mb((s.pswpout - p.pswpout) * DBGAUGE_PAGE_BYTES), mb((s.pswpin - p.pswpin) * DBGAUGE_PAGE_BYTES),
        mb(s.readBytes - p.readBytes), mb(s.writtenBytes - p.writtenBytes), s.ops - p.ops,
      ];
      // 読めなかった回をはさむと、差は何回分かをまとめた量になる
      if (prev.sampleAt !== prev.at) marks.push('差は' + Math.round((now - prev.sampleAt) / 60000) + '分間の量');
    }
  }
  return [
    Utilities.formatDate(new Date(now), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss'), gap,
    s ? mb(s.swapUsed) : '', diff[0], diff[1], diff[2], diff[3], diff[4], s && s.memAvailable !== null ? mb(s.memAvailable) : '',
    access.total, access.auto, access.stock, access.failed,
    marks.join('・'), probe ? probe.ms : '', metrics.code, metrics.ms, access.code, access.ms,
    now, access.total === '' ? '' : access.to,
    s ? s.pswpin : '', s ? s.pswpout : '', s ? s.readBytes : '', s ? s.writtenBytes : '', s ? s.ops : '', s && s.boot ? s.boot : '', s ? s.perDisk : '',
  ];
}

/** 読めた項目の名前の一覧を、最初の1回だけ別のタブに残す（あとで計器に足す物を、推測でなく実物から選ぶため） */
function dbGaugeWriteNames_(ss, names) {
  if (ss.getSheetByName(DBGAUGE_NAMES_SHEET)) return;
  var rows = Object.keys(names).sort().map(function (k) { return [k, names[k]]; });
  var sheet = ss.insertSheet(DBGAUGE_NAMES_SHEET);
  var lack = rows.length + 1 - sheet.getMaxRows();
  if (lack > 0) sheet.insertRowsAfter(sheet.getMaxRows(), lack);
  sheet.getRange(1, 1, rows.length + 1, 2).setValues([['項目の名前', '行数']].concat(rows));
}
