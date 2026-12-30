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
test("MA200: lama, >60 hari, golden cross, tembus + volume", () => {
  const mk = (cs, v = () => 100) => cs.map((c, i) => [i, c, c, c, c, v(i)]), rep = (n, c) => Array(n).fill(c), av = (w, i, m) => w.slice(i - m + 1, i + 1).reduce((a, x) => a + x, 0) / m;
  const down = Array.from({ length: 250 }, (_, i) => 500 - i);
  A.deepEqual(E.maStreak(mk([...down, ...rep(5, 900)])), { up: true, days: 5, capped: false }); A.deepEqual(E.maStreak(mk(down)), { up: false, days: 51, capped: true }); A.equal(E.maStreak(mk(rep(199, 1))), null);
  const s = Array.from({ length: 420 }, (_, i) => 100 + 20 * Math.sin(i / 23)), side = i => s[i] > av(s, i, 200); let n = 1; while (side(419 - n) === side(419)) n++;
  A.deepEqual(E.maStreak(mk(s)), { up: side(419), days: n, capped: false });
  A.equal(E.maSignals(mk([...rep(260, 100), ...rep(61, 130)])).hold, true); A.equal(E.maSignals(mk([...rep(260, 100), ...rep(60, 130)])).hold, false);
  const b = (n, x) => E.maSignals(mk([...rep(260, 100), ...rep(n, 130)], i => i === 260 ? x : 100)).brk;
  A.deepEqual(b(3, 180), { days: 3, x: 1.8 }); A.equal(b(3, 140), null); A.equal(b(7, 150).days, 7); A.equal(b(8, 500), null);
  const w = [...Array.from({ length: 230 }, (_, i) => 300 - i), ...Array.from({ length: 120 }, (_, i) => 70 + 3 * i)], d = mk(w); let x = 200; while (!(av(w, x, 50) > av(w, x, 200) && av(w, x - 1, 50) <= av(w, x - 1, 200))) x++;
  for (const [k, g] of [[0, 0], [1, 1], [14, 14], [15, 0]]) A.equal(E.maSignals(d.slice(0, x + k)).golden, g);
});
test("Buffett: owner earnings, nilai intrinsik, MOS, vonis", () => {
  A.equal(E.ownerEarn({ ni: 10, da: 4, capex: 9 }), 10); A.equal(E.ownerEarn({ ni: 10, da: 4, capex: 1, ocf: 20 }), 13); A.equal(E.ownerEarn({ ni: 10, da: 15, capex: 1, ocf: 9 }), 10); A.equal(E.ownerEarn({ ni: 10 }), 10);
  A.ok(Math.abs(E.intrinsic(100, .03, .10) - 100 * 1.03 / .07) < 1e-6); A.equal(E.intrinsic(-1, .03, .1), null); A.equal(E.intrinsic(1, .03, .03), null);
  const mk = (ni, o = {}) => ni.map((v, i) => ({ k: 2016 + i, ni: v, eq: 50, rev: 40, gp: 24, da: 2, capex: 2, ltd: 5, ic: 55, sh: 10, div: 0, buy: 0, ...o })), s = { price: 10, mcap: 100, industry: "Software" }, yes = { paham: [1, "a"], moat: [1, "b"] };
  const flat = mk(Array(10).fill(10)), v = E.buffett(s, { y: flat, fx: 1, px0: { k: 2020, p: 5 } }, 4, yes);
  A.ok(Math.abs(v.iv - E.intrinsic(10, 0, .1) / 10) < 1e-9); A.ok(Math.abs(v.mos - (v.iv - 10) / v.iv) < 1e-9); A.ok(v.lo <= v.iv && v.iv < v.hi); A.ok(Math.abs(E.intrinsic(10, 0, v.ret) - 100) < 1e-3); A.equal(v.buy, v.iv * .75);
  A.equal(E.buffett(s, { y: mk(Array(10).fill(10)), fx: .5 }, 4, yes).iv, v.iv / 2); A.ok(Math.abs(E.buffett(s, { y: flat, fx: 1 }, 7, yes).base.r - .11) < 1e-9);
  const g = Array.from({ length: 10 }, (_, i) => 5 * 1.1 ** i), cheap = E.buffett({ ...s, price: 5, mcap: 50 }, { y: mk(g), fx: 1, px0: { k: 2020, p: 1 } }, 4, yes);
  A.equal(cheap.verdict, "LAYAK, HARGA MENARIK"); A.equal(cheap.open, false); A.equal(E.buffett({ ...s, price: 90, mcap: 900 }, { y: mk(g), fx: 1 }, 4, yes).verdict, "LAYAK, TERLALU MAHAL"); A.equal(E.buffett(s, { y: mk(g), fx: 1 }, 4).open, true);
  const bad = E.buffett(s, { y: mk([1, -1, -1, -1, -1, 1, 1, 1, 1, 1]), fx: 1 }, 4, yes); A.equal(bad.iv, null); A.equal(bad.verdict, "TIDAK LAYAK"); A.match(bad.why, /rugi 4 dari 10/); A.equal(E.buffett(s, { y: mk([10, 10, 10]), fx: 1 }, 4, yes).iv, null);
  const bank = E.buffett({ ...s, industry: "Banks - Diversified" }, { y: flat, fx: 1 }, 4, yes); A.ok(!bank.tests.some(t => ["utang", "capex", "roic", "gm"].includes(t.k))); A.equal(E.buffett(s, { y: flat }, 4), null);
});
