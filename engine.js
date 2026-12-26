/* Semua hitungan dashboard. Dipakai browser (window.ENGINE) dan recorder/tests (require). Tanpa DOM, tanpa fetch. */
(function (root, make) { const e = make(); if (typeof module === "object" && module.exports) module.exports = e; else root.ENGINE = e; })(typeof self !== "undefined" ? self : this, function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ok = x => typeof x === "number" && Number.isFinite(x);
  const lerp = (x, x0, y0, x1, y1) => clamp(y0 + (x - x0) * (y1 - y0) / (x1 - x0), Math.min(y0, y1), Math.max(y0, y1));
  const sma = (a, n) => a.length < n ? null : a.slice(-n).reduce((s, x) => s + x, 0) / n;
  const ret = (a, n) => a.length > n ? a[a.length - 1] / a[a.length - 1 - n] - 1 : null;

  /* ---------- tren: dari harga tutup harian ---------- */
  function trend(closes) {
    return { ma50: sma(closes, 50), ma200: sma(closes, 200), r5: ret(closes, 5), r21: ret(closes, 21), r126: ret(closes, 126) };
  }

  /* ---------- skor 0-100 ---------- */
  const WEIGHTS = { trend: 40, value: 25, growth: 20, insider: 15 };

  function trendScore(s, spyR126) {
    const parts = [];
    const add = (w, v) => { if (v !== null) parts.push([w, clamp(v, 0, 1)]); };
    add(30, ok(s.ma200) ? +(s.price > s.ma200) : null);
    add(20, ok(s.ma200) && ok(s.ma50) ? +(s.ma50 > s.ma200) : null);
    add(15, ok(s.ma50) ? +(s.price > s.ma50) : null);
    add(20, ok(s.r126) && ok(spyR126) ? lerp(s.r126 - spyR126, -.2, 0, .2, 1) : null);
    add(15, ok(s.hi52) ? lerp(s.price / s.hi52 - 1, -.4, 0, -.05, 1) : null);
    const w = parts.reduce((a, p) => a + p[0], 0);
    return w < 50 ? null : 100 * parts.reduce((a, p) => a + p[0] * p[1], 0) / w;
  }
  // P/E proyeksi: 12 ke bawah = 100, 60 ke atas = 0. Laba proyeksi negatif = 0.
  function valueScore(s) {
    if (ok(s.epsFwd) && s.epsFwd <= 0) return 0;
    return ok(s.peFwd) && s.peFwd > 0 ? lerp(s.peFwd, 12, 100, 60, 0) : null;
  }
  function growthScore(s) {
    const g = ok(s.revG) ? lerp(s.revG, 0, 0, .3, 100) : null, m = ok(s.opM) ? lerp(s.opM, 0, 0, .3, 100) : null;
    return g === null ? m : m === null ? g : (g + m) / 2;
  }
  // Pembelian di pasar terbuka jauh lebih informatif daripada penjualan (sering rutin, untuk pajak atau diversifikasi).
  function insiderScore(i, mcap) {
    if (!i) return null;
    if (i.buyUsd >= 1e5 && i.buyUsd > i.sellUsd) return i.buyers >= 2 ? 100 : 75;
    if (i.sellUsd > 0) return ok(mcap) && i.sellUsd / mcap > .001 ? 20 : 40;
    return 50;
  }
  function score(s, insider, spyR126) {
    if (s.lev) return null;
    const c = { trend: trendScore(s, spyR126), value: s.etf ? null : valueScore(s), growth: s.etf ? null : growthScore(s), insider: s.etf ? null : insiderScore(insider, s.mcap) };
    let w = 0, t = 0;
    for (const k in WEIGHTS) if (c[k] !== null) { w += WEIGHTS[k]; t += WEIGHTS[k] * c[k]; }
    if (c.trend === null || !w) return null;
    const total = Math.round(t / w);
    return { total, filled: w, parts: c, label: total >= 65 ? "KUAT" : total >= 45 ? "PANTAU" : "LEMAH" };
  }

  /* ---------- insider ---------- */
  // Hanya transaksi pasar terbuka (Purchase / Sale). Hibah saham, opsi, dan hadiah tidak dihitung.
  function insiderKind(text) {
    const t = String(text || "").toLowerCase();
    if (t.startsWith("purchase")) return "buy";
    if (t.startsWith("sale")) return "sell";
    return null;
  }
  function insiderSum(tx, now, days = 90) {
    const from = now - days * 864e5, r = { buyUsd: 0, sellUsd: 0, buyers: 0, sellers: 0 }, b = new Set(), s = new Set();
    for (const x of tx) {
      if (x.t < from || !(x.usd > 0)) continue;
      if (x.k === "buy") { r.buyUsd += x.usd; b.add(x.who); } else { r.sellUsd += x.usd; s.add(x.who); }
    }
    r.buyers = b.size; r.sellers = s.size;
    return r;
  }

  /* ---------- token ---------- */
  // Harga bStock di Binance Spot mengikuti 1 saham. Token Ondo mewakili `multiplier` saham.
  const fair = (tok, stock) => tok.kind === "ondo" ? stock * tok.mult : stock;
  const premium = (tokPrice, tok, stock) => ok(tokPrice) && tokPrice > 0 && ok(stock) && stock > 0 ? tokPrice / fair(tok, stock) - 1 : null;
  function liquidity(avgVol, spread) {
    if (!ok(avgVol)) return null;
    if (avgVol >= 5e5 && (!ok(spread) || spread <= .0015)) return "likuid";
    if (avgVol >= 5e4 && (!ok(spread) || spread <= .005)) return "cukup";
    return "tipis";
  }
  // Beli `usd` lewat order pasar: harga rata-rata dan selisih dari harga jual terbaik.
  function buyImpact(asks, usd) {
    let left = usd, qty = 0;
    for (const [p, q] of asks) { const take = Math.min(left, p * q); qty += take / p; left -= take; if (left <= 1e-9) break; }
    if (!asks.length || !qty) return null;
    const avg = (usd - left) / qty;
    return { avg, slip: avg / asks[0][0] - 1, filled: (usd - left) / usd, qty };
  }

  /* ---------- jam bursa US ---------- */
  const HOLIDAYS = new Set(["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]);
  const HALF = new Set(["2026-12-24", "2027-11-26"]);
  const nyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
  function ny(ms) {
    const p = Object.fromEntries(nyFmt.formatToParts(ms).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, wd: p.weekday };
  }
  const tradingDay = d => !["Sat", "Sun"].includes(d.wd) && !HOLIDAYS.has(d.date);
  function phaseAt(ms) {
    const d = ny(ms);
    if (!tradingDay(d)) return "tutup";
    const close = HALF.has(d.date) ? 780 : 960, end = HALF.has(d.date) ? 1020 : 1200;
    return d.min < 240 ? "tutup" : d.min < 570 ? "pre" : d.min < close ? "buka" : d.min < end ? "after" : "tutup";
  }
  function market(ms) {
    const phase = phaseAt(ms), m0 = Math.floor(ms / 6e4) * 6e4, want = phase === "buka" ? p => p !== "buka" : p => p === "buka";
    let t = m0;
    for (let i = 0; i < 2100 && !want(phaseAt(t)); i++) t += 3e5 - (t % 3e5);
    return { phase, next: t };
  }

  return { WEIGHTS, clamp, ok, sma, trend, trendScore, valueScore, growthScore, insiderScore, score, insiderKind, insiderSum, fair, premium, liquidity, buyImpact, phaseAt, market };
});
