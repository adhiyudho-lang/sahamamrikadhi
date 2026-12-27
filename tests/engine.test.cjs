const test = require("node:test"), A = require("node:assert/strict"), E = require("../engine.js");
const T = s => Date.parse(s);
test("jam bursa: hari kerja, libur, tutup awal, WIB musim panas/dingin", () => {
  A.equal(E.phaseAt(T("2026-12-24T17:59:00Z")), "buka"); A.equal(E.phaseAt(T("2026-12-24T18:01:00Z")), "after");
  A.equal(E.phaseAt(T("2026-12-25T16:00:00Z")), "tutup"); A.equal(E.phaseAt(T("2026-12-28T09:30:00Z")), "pre");
  A.equal(E.phaseAt(T("2027-07-06T13:30:00Z")), "buka"); A.equal(E.phaseAt(T("2027-07-05T15:00:00Z")), "tutup");
  A.equal(new Date(E.market(T("2026-12-26T21:33:00Z")).next).toISOString(), "2026-12-28T14:30:00.000Z");
  A.equal(new Date(E.market(T("2026-12-28T15:01:00Z")).next).toISOString(), "2026-12-28T21:00:00.000Z");
});
test("selisih token dan jam tutup terakhir", () => {
  A.ok(Math.abs(E.premium(87.51, 87.33) - .00206) < 1e-4); A.equal(E.premium(null, 5), null); A.equal(E.premium(5, 0), null);
  const c = s => new Date(E.lastClose(T(s))).toISOString();
  A.equal(c("2026-12-27T12:00:00Z"), "2026-12-24T18:00:00.000Z"); A.equal(c("2026-12-28T16:00:00Z"), "2026-12-24T18:00:00.000Z"); A.equal(c("2026-12-28T21:01:00Z"), "2026-12-28T21:00:00.000Z");
  A.equal(E.isHalf(T("2026-12-24")), true); A.equal(E.isHalf(T("2026-12-23")), false);
});
test("insider: hanya pasar terbuka, jendela 90 hari, beli bersih", () => {
  A.equal(E.insiderKind("Stock Award(Grant) at price 0.00"), null); A.equal(E.insiderKind("Sale at price 1"), "sell"); A.equal(E.insiderKind("Purchase at price 1"), "buy");
  const n = T("2026-12-26"), r = E.insiderSum([{ t: n - 1e8, k: "buy", usd: 2e5, who: "A" }, { t: n - 1e8, k: "buy", usd: 1e5, who: "A" }, { t: n - 100 * 864e5, k: "sell", usd: 9e9, who: "B" }], n);
  A.deepEqual(r, { buyUsd: 3e5, sellUsd: 0, buyers: 1, sellers: 0 }); A.equal(E.insiderScore(r, 1e9), 75);
  A.equal(E.insiderScore({ buyUsd: 1e6, sellUsd: 5e6, buyers: 3, sellers: 2 }, 1e12), 40); A.equal(E.insiderScore(null), null);
});
test("skor: N/A dibagi ulang, ETF tren saja, leverage tanpa skor", () => {
  const s = { price: 110, ma50: 105, ma200: 100, r126: .3, hi52: 110, peFwd: 12, epsFwd: 5, revG: .3, opM: .3, mcap: 1e12 };
  A.equal(E.score(s, { buyUsd: 2e5, sellUsd: 0, buyers: 2 }, .05).total, 100);
  const na = E.score({ ...s, revG: null, opM: null }, null, .05); A.equal(na.filled, 65); A.equal(na.parts.growth, null);
  A.equal(E.score({ ...s, etf: true }, null, .05).filled, 40); A.equal(E.score({ ...s, lev: true }, null, .05), null);
  A.equal(E.valueScore({ epsFwd: -1, peFwd: -20 }), 0); A.equal(E.valueScore({}), null);
  A.equal(E.score({ price: 5 }, null, .05), null);
});
test("likuiditas dan simulasi beli", () => {
  A.equal(E.liquidity(6e5, .001), "likuid"); A.equal(E.liquidity(6e5, .003), "cukup"); A.equal(E.liquidity(1e4, 0), "tipis"); A.equal(E.liquidity(null, 0), null);
  const r = E.buyImpact([[100, 5], [110, 10]], 1050); A.equal(r.filled, 1); A.ok(Math.abs(r.qty - 10) < 1e-9); A.ok(Math.abs(r.slip - .05) < 1e-9);
  A.ok(E.buyImpact([[100, 1]], 200).filled === .5); A.equal(E.buyImpact([], 100), null);
});
test("peluang The Fed dinormalkan ke 100%", () => {
  const m = (yes_sub_title, b, a) => ({ yes_sub_title, yes_bid_dollars: b, yes_ask_dollars: a });
  const o = E.fedOdds([m("Hike 25bps", ".88", ".90"), m("Fed maintains rate", ".10", ".12"), m("Cut 25bps", ".00", ".02"), m("Hike >25bps", ".00", ".02")]);
  A.ok(Math.abs(o.cut + o.hold + o.hike - 1) < 1e-9); A.ok(Math.abs(o.hike - .9 / 1.02) < 1e-9);
  A.equal(E.fedOdds([m("Lainnya", ".5", ".5")]), null); A.equal(E.fedOdds([m("Hike 25bps", ".1", ".1")]), null);
});
test("sinyal pasar dan risiko", () => {
  const s = E.signals({ spx: 110, ma50: 105, ma200: 100, breadth: .7, fng: 60, vix: 14, fomc: { cut: .1, hold: .2, hike: .7 } });
  A.deepEqual(s.v, { trend: 1, breadth: 1, mood: 1, vix: 1, rate: -1 }); A.equal(s.state, "Mendukung");
  A.equal(E.signals({ spx: 90, ma50: 95, ma200: 100, breadth: .3, fng: 90, vix: 35 }).state, "Menekan"); A.equal(E.signals({}).n, 0); A.equal(E.signals({ fng: 54 }).v.mood, 0);
  const up = Array.from({ length: 80 }, (_, i) => 100 * 1.01 ** i); A.ok(E.risk(up).vola < 1e-6); A.equal(E.risk(up).mdd, 0);
  A.ok(Math.abs(E.risk([...up, up[79] / 2]).mdd + .5) < 1e-9); A.equal(E.risk([1, 2]).vola, null);
});
test("treemap: luas sebanding nilai, tidak keluar bidang", () => {
  const b = E.treemap([{ value: 60 }, { value: 30 }, { value: 10 }, { value: 0 }], 300, 200); A.equal(b.length, 3);
  for (const x of b) { A.ok(Math.abs(x.w * x.h - x.value * 600) < 1e-6); A.ok(x.x + x.w < 300.001 && x.y + x.h < 200.001); }
});
