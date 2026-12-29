// 実行: node --experimental-strip-types --test src/pages/fc-ticket/subscriptionMerge.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChange, contentFromSignature, mergeRemote, sameContent, toSyncContent, type SyncContent } from "./subscriptionMerge.ts";

const c = (o: Partial<SyncContent> = {}): SyncContent => ({
  includedIds: [], retention: "after-event-1m", eventLead: { hours: 3, dayBefore: false }, eventLeadOverrides: {},
  attendingNewsUids: [], paidNewsUids: [], watchNewsUids: [], ...o,
});
const inc = (b: string[] | null, l: string[], r: string[]) =>
  applyChange(l, mergeRemote(b && c({ includedIds: b }), c({ includedIds: l }), c({ includedIds: r })).included).sort();

test("両方の端末で足した物が残る", () => assert.deepEqual(inc(["a"], ["a", "c"], ["a", "b"]), ["a", "b", "c"]));
test("この端末で外した物は戻らない", () => assert.deepEqual(inc(["a", "b"], ["a"], ["a", "b"]), ["a"]));
test("もう片方で外した物は外れる", () => assert.deepEqual(inc(["a", "b"], ["a", "b", "c"], ["a"]), ["a", "c"]));
test("最後に合わせた控えが無ければ、消さずに足すだけ", () => assert.deepEqual(inc(null, ["a", "b"], ["a", "c"]), ["a", "b", "c"]));
test("前の版の印から作った控えでは、足すだけで外さない", () => {
  const m = mergeRemote(c({ includedIds: ["a", "p", "x"], watchNewsUids: ["p"] }), c({ includedIds: ["a", "p"], watchNewsUids: ["p"] }), c({ includedIds: ["a", "b", "x"] }), false);
  assert.deepEqual(m.included, { added: ["b"], removed: [] }); // 手元で外した x も戻らない
  assert.deepEqual(m.watch.removed, []);
});
test("入金済みになって気になるから外れた公演は、気になるに残す", () => {
  const m = mergeRemote(c({ watchNewsUids: ["x", "y"] }), c({ watchNewsUids: ["x", "y"] }), c({ attendingNewsUids: ["x"], paidNewsUids: ["x"] }));
  assert.deepEqual(m.watch.removed, ["y"]);
  assert.deepEqual(m.paid.added, ["x"]);
  assert.deepEqual(m.attending.added, ["x"]);
});
test("設定は片方だけが変えたならそれを取り、両方なら手元を残す", () => {
  assert.equal(mergeRemote(c(), c(), c({ retention: "6m" })).retention, "6m");
  assert.equal(mergeRemote(c(), c({ retention: "forever" }), c({ retention: "6m" })).retention, undefined);
  const one = { hours: 5, dayBefore: false }, two = { hours: 6, dayBefore: true };
  const m = mergeRemote(c({ eventLeadOverrides: { k: one } }), c({ eventLeadOverrides: { k: one, m: two } }), c({ eventLeadOverrides: { n: two } }));
  assert.deepEqual(m.eventLeadOverrides, { m: two, n: two });
});
test("変化が無ければ何も出さない", () => {
  const m = mergeRemote(c({ includedIds: ["a"] }), c({ includedIds: ["a"] }), c({ includedIds: ["a"] }));
  assert.deepEqual([m.included.added, m.included.removed, m.retention, m.eventLeadOverrides], [[], [], undefined, undefined]);
});
test("前の版の送信済みの印から控えを組み立てる（鍵に | が入っていても）", () => {
  const ovr = { "秋ツアー|1790000000000": { hours: null, dayBefore: true } };
  const sig = ["s1", "a,b", "6m", JSON.stringify({ hours: 3, dayBefore: false }), JSON.stringify(ovr), "x", "", "y,z"].join("|");
  const got = contentFromSignature("s1", sig);
  assert.ok(got && sameContent(got, c({ includedIds: ["b", "a"], retention: "6m", eventLeadOverrides: ovr, attendingNewsUids: ["x"], watchNewsUids: ["z", "y"] })));
  assert.equal(contentFromSignature("s2", sig), null);
  assert.equal(contentFromSignature("s1", null), null);
});
test("形の違う物は受け取らない", () => assert.equal(toSyncContent({ v: 1 }), null));
