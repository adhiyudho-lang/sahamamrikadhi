const test = require("node:test"), A = require("node:assert/strict"), { parseToko, parseFng } = require("../recorder/parse.cjs");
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
