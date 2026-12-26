const test = require("node:test"), A = require("node:assert/strict"), E = require("../engine.js");
const T = s => Date.parse(s);
test("jam bursa: hari kerja, libur, tutup awal, WIB musim panas/dingin", () => {
  A.equal(E.phaseAt(T("2026-12-24T17:59:00Z")), "buka"); A.equal(E.phaseAt(T("2026-12-24T18:01:00Z")), "after");
  A.equal(E.phaseAt(T("2026-12-25T16:00:00Z")), "tutup"); A.equal(E.phaseAt(T("2026-12-28T09:30:00Z")), "pre");
  A.equal(E.phaseAt(T("2027-07-06T13:30:00Z")), "buka"); A.equal(E.phaseAt(T("2027-07-05T15:00:00Z")), "tutup");
  A.equal(new Date(E.market(T("2026-12-26T21:33:00Z")).next).toISOString(), "2026-12-28T14:30:00.000Z");
  A.equal(new Date(E.market(T("2026-12-28T15:01:00Z")).next).toISOString(), "2026-12-28T21:00:00.000Z");
});
test("selisih: bStock 1:1 (multiplier tidak dipakai), Ondo dikali multiplier", () => {
  A.ok(Math.abs(E.premium(87.51, { kind: "bstock", mult: 8 }, 87.33) - .00206) < 1e-4);
  A.ok(Math.abs(E.premium(655, { kind: "ondo", mult: 10 }, 65.5)) < 1e-9); A.equal(E.premium(null, { kind: "bstock" }, 5), null);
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
