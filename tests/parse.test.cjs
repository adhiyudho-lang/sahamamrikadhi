const test = require("node:test"), A = require("node:assert/strict"), { parseToko, parseFng, parseCandles, parseSec, parseYahooYears, mergeYears } = require("../recorder/parse.cjs");
const art = (created_at, title, body) => ({ created_at: created_at + "T00:00:00Z", title, body, html_url: "u" + created_at });
test("pengumuman Tokocrypto: listing, penjelasan, panduan, delisting", () => {
  const list = art("2026-10-28", "Tokocrypto Tambahkan 2 Tokenized Stocks Baru", "<p>Adobe Tokenized Stocks ($ADBEB) Zoom Tokenized Stocks ($ZMB)</p><p>Tentang Adobe Tokenized Stocks ($ADBEB) Adobe memberikan eksposur terhadap saham Adobe Inc. (NASDAQ: ADBE) . Adobe dikenal lewat Photoshop &amp; Acrobat. Underlying Asset: Adobe</p>");
  const r = parseToko([art("2026-11-01", "Apa Itu Adobe Tokenized bStocks (ADBEB)?", "NVDAB"), list, art("2026-11-02", "Dividen Tokenized Stocks MSFTB", "MSFTB/USDT"), art("2026-11-03", "Listing koin baru", "NVDAB")], ["ADBEB", "ZMB", "MUB", "MSFTB", "NVDAB"]);
  A.deepEqual(Object.keys(r.on), ["ADBEB", "ZMB"]); A.equal(r.on.ADBEB.since, "2026-10-28"); A.equal(r.on.ADBEB.guide, "u2026-11-01");
  A.equal(r.on.ADBEB.about, "Adobe memberikan eksposur terhadap saham Adobe Inc. (NASDAQ: ADBE). Adobe dikenal lewat Photoshop & Acrobat.");
  const d = parseToko([list, art("2026-12-01", "Delisting Tokenized Stocks ZMB", "ZMB/USDT")], ["ADBEB", "ZMB"]); A.deepEqual(Object.keys(d.on), ["ADBEB"]); A.deepEqual(d.off, ["ZMB"]);
});
test("Fear & Greed: dibaca, dan ditolak bila tidak konsisten", () => {
  const h = v => `<title>Fear and Greed Index: ${v} (Neutral)</title><p>Now</p><p>Neutral</p><b>54</b> Yesterday Neutral 49 1 Week Ago Fear 37 1 Month Ago Extreme Fear 11`;
  A.deepEqual(parseFng(h(54)), { v: 54, d1: 49, w1: 37, m1: 11 }); A.throws(() => parseFng(h(20))); A.throws(() => parseFng("<html></html>"));
});
test("candle: close kosong di hari terakhir diisi dari meta, hari lain dibuang", () => {
  const D = 86400, ch = (mt) => ({ timestamp: [10 * D + 52200, 11 * D + 52200, 12 * D + 52200], meta: { regularMarketPrice: 7, regularMarketTime: mt, regularMarketDayHigh: 9, regularMarketDayLow: 6, regularMarketVolume: 50 }, indicators: { quote: [{ open: [1, 2, null], high: [1, 2, null], low: [1, 2, null], close: [1, null, null], volume: [5, 5, null] }] } });
  assertEq(parseCandles(ch(12 * D + 75600)), [[10 * D, 1, 1, 1, 1, 5], [12 * D, 7, 9, 6, 7, 50]]); assertEq(parseCandles(ch(11 * D + 75600)), [[10 * D, 1, 1, 1, 1, 5]]);
});
function assertEq(a, b) { A.deepEqual(a, b); }
test("laporan tahunan: SEC hanya setahun penuh, revisi terbaru menang, digabung dengan Yahoo tanpa tahun bolong", () => {
  const r = (k, val, filed = "2020-02-01", form = "10-K") => ({ start: k + "-01-01", end: k + "-12-31", val, filed, form });
  const sec = parseSec({ facts: { "us-gaap": { NetIncomeLoss: { units: { USD: [r(2016, 1), r(2018, 3), r(2019, 4), r(2019, 5, "2021-02-01"), { ...r(2019, 99), start: "2019-10-01" }, r(2019, 98, "2022-02-01", "10-Q")] } } } } }, "USD");
  assertEq([sec[2018].ni, sec[2019].ni], [3, 5]);
  const y = parseYahooYears([{ meta: { type: ["annualNetIncomeCommonStockholders"] }, annualNetIncomeCommonStockholders: [null, { asOfDate: "2020-12-31", currencyCode: "USD", reportedValue: { raw: 7 } }] }, { meta: { type: ["annualCapitalExpenditure"] }, annualCapitalExpenditure: [{ asOfDate: "2020-12-31", reportedValue: { raw: -2 } }] }]);
  assertEq([y.cur, y.by[2020].ni, y.by[2020].capex, y.ttm], ["USD", 7, 2, null]); assertEq(mergeYears(sec, y.by).map(x => x.k), [2018, 2019, 2020]);
});
