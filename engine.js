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

  // Posisi terhadap MA200, aturan sama dengan Whale Terminal. c = candle harian selesai [t,o,h,l,c,v].
  // Lama berturut-turut tutup di sisi yang sama; capped = riwayat habis, jadi bisa lebih lama.
  function maStreak(c, n = 200) {
    if (!c || c.length < n) return null;
    let s = 0; for (let i = c.length - n; i < c.length; i++) s += c[i][4];
    let up = null, days = 0;
    for (let i = c.length - 1; i >= n - 1; i--) {
      const u = c[i][4] > s / n; if (up === null) up = u; else if (u !== up) return { up, days, capped: false };
      days++; s += (i >= n ? c[i - n][4] : 0) - c[i][4];
    }
    return { up, days, capped: true };
  }
  // hold: > 60 hari di atas MA200. golden: MA50 memotong naik MA200, maks. 14 hari lalu.
  // brk: tembus ke atas MA200 maks. 7 hari lalu dengan volume hari itu >= 1,5x rata-rata 20 hari sebelumnya.
  const MA_RULE = { hold: 60, golden: 14, brk: 7, vol: 1.5, base: 20 };
  function maSignals(c, R = MA_RULE) {
    const s = maStreak(c), out = { hold: false, golden: 0, brk: null }; if (!s) return out;
    const n = c.length, mean = (a, b, k) => c.slice(a, b).reduce((t, x) => t + x[k], 0) / (b - a), over = i => mean(i - 49, i + 1, 4) > mean(i - 199, i + 1, 4);
    out.hold = s.up && s.days > R.hold;
    for (let k = 1; k <= R.golden && n - k - 1 >= 199; k++) { if (!over(n - k)) break; if (!over(n - k - 1)) { out.golden = k; break; } }
    const i = n - s.days;
    if (s.up && !s.capped && s.days <= R.brk && i >= R.base) { const b = mean(i - R.base, i, 5), x = b > 0 ? c[i][5] / b : 0; if (x >= R.vol) out.brk = { days: s.days, x }; }
    return out;
  }

  // Risiko: gejolak tahunan dari 60 return harian, dan penurunan terdalam dari puncak dalam 252 hari bursa.
  function risk(closes) {
    if (closes.length < 61) return { vola: null, mdd: null };
    const c = closes.slice(-61), r = c.slice(1).map((x, i) => Math.log(x / c[i])), m = r.reduce((a, x) => a + x, 0) / r.length;
    let top = 0, mdd = 0;
    for (const x of closes.slice(-252)) { top = Math.max(top, x); mdd = Math.min(mdd, x / top - 1); }
    return { vola: Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1) * 252), mdd };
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

  /* ---------- ringkasan pasar: lima sinyal, 1 mendukung, 0 netral, -1 menekan ---------- */
  function signals({ spx, ma50, ma200, breadth, fng, vix, fomc }) {
    const band = (x, lo, hi) => !ok(x) ? null : x >= hi ? 1 : x >= lo ? 0 : -1;
    const v = {
      trend: ok(spx) && ok(ma200) && ok(ma50) ? (spx > ma200 ? +(spx > ma50) : -1) : null,
      breadth: band(breadth, .4, .6),
      mood: !ok(fng) ? null : fng > 75 ? 0 : band(fng, 25, 56), // 25-55 netral; di atas 75 = terlalu serakah
      vix: ok(vix) ? band(-vix, -30, -20) : null,
      rate: fomc ? (fomc.cut > .5 ? 1 : fomc.hike > .5 ? -1 : 0) : null };
    const l = Object.values(v).filter(x => x !== null), sum = l.reduce((a, x) => a + x, 0);
    return { v, good: l.filter(x => x > 0).length, bad: l.filter(x => x < 0).length, n: l.length, state: sum >= 2 ? "Mendukung" : sum <= -2 ? "Menekan" : "Campuran" };
  }
  // Peluang keputusan The Fed dari harga pasar Kalshi (titik tengah bid/ask), dinormalkan ke 100%.
  function fedOdds(markets) {
    const o = { cut: 0, hold: 0, hike: 0 };
    for (const m of markets) {
      const b = +m.yes_bid_dollars, a = +m.yes_ask_dollars, p = Number.isFinite(b) && Number.isFinite(a) ? (a + b) / 2 : NaN, t = String(m.yes_sub_title || "");
      const k = /^cut/i.test(t) ? "cut" : /^hike/i.test(t) ? "hike" : /maintain/i.test(t) ? "hold" : null;
      if (!k || !Number.isFinite(p)) return null;
      o[k] += p;
    }
    const s = o.cut + o.hold + o.hike;
    return s > .8 && s < 1.25 ? { cut: o.cut / s, hold: o.hold / s, hike: o.hike / s } : null;
  }

  /* ---------- treemap (dari Whale Terminal): luas kotak sebanding dengan nilai ---------- */
  function treemap(items, W, Hh) {
    const xs = items.filter(i => i.value > 0).sort((a, b) => b.value - a.value), total = xs.reduce((s, i) => s + i.value, 0), out = [];
    if (!total || W <= 0 || Hh <= 0) return out;
    const k = W * Hh / total; let x = 0, y = 0, w = W, h = Hh, i = 0;
    const worst = (row, sum, side) => { const s2 = sum * sum, w2 = side * side; return Math.max(w2 * row[0] / s2, s2 / (w2 * row[row.length - 1])); };
    while (i < xs.length) {
      const side = Math.min(w, h), row = [xs[i].value * k]; let sum = row[0], j = i + 1;
      while (j < xs.length) { const a = xs[j].value * k; if (worst([...row, a], sum + a, side) > worst(row, sum, side)) break; row.push(a); sum += a; j++; }
      const thick = sum / side; let off = 0;
      row.forEach((a, n) => { const len = a / thick; out.push(Object.assign({}, xs[i + n], w >= h ? { x, y: y + off, w: thick, h: len } : { x: x + off, y, w: len, h: thick })); off += len; });
      if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
      i = j;
    }
    return out;
  }

  /* ---------- valuasi ala Warren Buffett ----------
     Nilai intrinsik = owner earnings (surat pemegang saham 1986) didiskonto: 10 tahun + nilai sisa.
     Belanja modal perawatan dianggap sebesar penyusutan (atau seluruh belanja modal bila lebih kecil).
     f = { y:[{k,ni,eq,rev,gp,da,capex,ocf,sbc,ltd,ic,sh,div,buy}] tahun lama->baru, ttm:{ni}|null, px0:{k,p}, fx }; s = saham. */
  const BF = { disc: .10, spread: .04, gEnd: .03, gMax: .12, gCut: .75, mos: .25, years: 10, minYears: 5 };
  // Penyusutan di atas belanja modal boleh ditambahkan, asal kasnya benar-benar ada (amortisasi film Netflix bukan uang bebas).
  function ownerEarn(x) {
    if (!ok(x.da) || !ok(x.capex) || x.da <= x.capex) return x.ni;
    return ok(x.ocf) ? Math.min(x.ni + x.da - x.capex, Math.max(x.ni, x.ocf - x.capex - (x.sbc || 0))) : x.ni;
  }
  const avg = a => { const x = a.filter(ok); return x.length ? x.reduce((t, v) => t + v, 0) / x.length : null; };
  function intrinsic(oe, g, r, gEnd = BF.gEnd) {
    if (!(oe > 0) || r <= gEnd) return null;
    let v = 0, x = oe;
    for (let i = 1; i <= 10; i++) { x *= 1 + (i <= 5 ? g : g + (gEnd - g) * (i - 5) / 5); v += x / (1 + r) ** i; }
    return v + x * (1 + gEnd) / (r - gEnd) / (1 + r) ** 10;
  }
  function buffett(s, f, us10y, opinion) {
    if (!f || !f.y || !(s.mcap > 0) || !(s.price > 0) || !(f.fx > 0)) return null;
    const y = f.y.slice(-BF.years), n = y.length, ni = y.map(x => x.ni), last4 = y.slice(-4), L = y[n - 1] || {}, bank = /bank|insurance|capital markets|asset management/i.test(s.industry || "");
    const loss = ni.filter(v => v <= 0).length, roes = y.map((x, i) => { const e = i && y[i - 1].eq > 0 && x.eq > 0 ? (x.eq + y[i - 1].eq) / 2 : x.eq; return e > 0 && ok(x.ni) ? x.ni / e : null; }), roe = avg(roes);
    const oeOf = x => bank ? x.ni : ownerEarn(x), rec = y.map(oeOf);
    if (f.ttm && ok(f.ttm.ni)) rec.push(f.ttm.ni + (rec[n - 1] - L.ni));
    const recent = avg(rec.slice(-3)), a = avg(ni.slice(0, 3)), b = avg(ni.slice(-3)), cagr = n >= 6 && a > 0 && b > 0 ? (b / a) ** (1 / (n - 3)) - 1 : null;
    // dasar laba: rata-rata 3 tahun; bila pernah rugi, dibatasi ROE rata-rata x modal sekarang supaya puncak siklus tidak dianggap normal
    const cyc = loss > 1 || (loss > 0 && bank), one1 = loss === 1, oe = loss > 0 && roe !== null && L.eq > 0 ? Math.min(recent, roe * L.eq) : recent;
    const g = cyc || cagr === null ? BF.gEnd : clamp(cagr * BF.gCut, 0, one1 ? BF.gMax / 2 : BF.gMax), r = Math.max(BF.disc, ok(us10y) ? us10y / 100 + BF.spread : 0);
    const why = n < BF.minYears ? `riwayat laba baru ${n} tahun` : loss / n > .3 ? `rugi ${loss} dari ${n} tahun` : !(oe > 0) ? "laba normalnya negatif" : null;
    // hasil per tahun bila dibeli di harga sekarang: tingkat diskonto yang membuat nilai = harga
    let ret = null; if (intrinsic(oe, g, .035) !== null && !why) { let a1 = .035, b1 = .5; for (let i = 0; i < 40; i++) { const m = (a1 + b1) / 2; intrinsic(oe, g, m) * f.fx > s.mcap ? a1 = m : b1 = m; } ret = a1; }
    const sh = s.mcap / s.price, per = x => x === null ? null : x * f.fx / sh, val = (gg, rr) => why ? null : per(intrinsic(oe, gg, rr));
    const iv = val(g, r), lo = val(g / 2, r + .01), hi = val(cyc || cagr === null ? .05 : clamp(cagr, 0, one1 ? .08 : .15), r - .01), mos = iv ? (iv - s.price) / iv : null;

    const T = [], add = (grp, k, name, st, txt) => T.push({ grp, k, name, st, txt }), band = (x, good, okay) => x === null ? null : x >= good ? 1 : x >= okay ? .5 : 0, p = (x, d = 0) => (x * 100).toFixed(d).replace(".", ",").replace("-", "−") + "%", o = opinion || {};
    const have = k => last4.filter(x => ok(x[k])), gm = avg(have("gp").filter(x => x.rev > 0).map(x => x.gp / x.rev)), nm = avg(have("ni").filter(x => x.rev > 0).map(x => x.ni / x.rev)), roic = avg(have("ic").filter(x => x.ic > 0).map(x => x.ni / x.ic));
    add("Bisnis", "paham", "Mudah dipahami", o.paham ? o.paham[0] : null, o.paham ? o.paham[1] : "Cek sendiri: bisakah Anda menjelaskan cara perusahaan ini mencari uang dalam satu kalimat?");
    add("Bisnis", "laba", "Laba konsisten", n < BF.minYears ? 0 : loss === 0 && (cagr === null || cagr > 0) ? (n >= 8 ? 1 : .5) : loss <= 1 || loss / n <= .2 ? .5 : 0, `Untung ${n - loss} dari ${n} tahun${cagr !== null ? `, laba tumbuh ${p(cagr)} per tahun` : ""}`);
    add("Bisnis", "moat", "Keunggulan tahan lama (moat)", o.moat ? o.moat[0] : null, o.moat ? o.moat[1] : "Cek sendiri: apa yang mencegah pesaing merebut pelanggannya dalam 10 tahun?");
    if (!bank) add("Bisnis", "gm", "Kuat menentukan harga", band(gm, .4, .25), gm === null ? "Data margin kotor tidak ada" : `Margin kotor ${p(gm)}; Buffett suka di atas 40%`);
    const s0 = last4.find(x => x.sh > 0), s1 = last4.filter(x => x.sh > 0).pop(), dil = s0 && s1 !== s0 ? (s1.sh / s0.sh) ** (1 / (s1.k - s0.k)) - 1 : null;
    add("Manajemen", "saham", "Tidak menggerus pemegang saham", dil === null ? null : dil <= .002 ? 1 : dil <= .02 ? .5 : 0, dil === null ? "Data jumlah saham tidak ada" : `Jumlah saham ${dil < 0 ? "berkurang" : "bertambah"} ${p(Math.abs(dil), 1)} per tahun`);
    let one = null, ot = "Data tidak cukup";
    if (f.px0 && f.px0.p > 0) { const w = y.filter(x => x.k > f.px0.k), kept = w.length ? w.reduce((t, x) => t + x.ni - (x.div || 0) - (x.buy || 0), 0) * f.fx / sh : null, dp = s.price - f.px0.p; if (kept !== null) { one = kept <= 0 ? (dp > 0 ? 1 : 0) : band(dp / kept, 1, .5); ot = kept <= 0 ? (dp > 0 ? "Laba dikembalikan ke pemegang saham dan harga tetap naik" : "Laba tidak ditahan, harga juga turun") : `Tiap $1 laba ditahan menjadi $${(dp / kept).toFixed(1).replace(".", ",").replace("-", "−")} nilai saham`; } }
    add("Manajemen", "satu", "Laba ditahan jadi nilai", one, ot);
    add("Manajemen", "jujur", "Jujur dan tidak ikut-ikutan", null, "Cek sendiri: di surat tahunan, apakah direksi mengakui kesalahan, bukan hanya pamer?");
    add("Keuangan", "roe", "ROE tinggi", band(roe, .15, .1), roe === null ? "Modal negatif, ROE tidak bermakna" : `Rata-rata ${p(roe)} dalam ${roes.filter(ok).length} tahun; syarat 15%`);
    if (!bank) {
      add("Keuangan", "roic", "Untung tanpa bantuan utang", band(roic, .12, .08), roic === null ? "Data tidak ada" : `Laba ${p(roic)} dari seluruh modal termasuk utang; syarat 12%`);
      const DL = have("ltd").pop(), debt = DL && oe > 0 ? DL.ltd / oe : null; add("Keuangan", "utang", "Utang kecil", oe > 0 ? (debt === null ? null : debt <= 4 ? 1 : debt <= 6 ? .5 : 0) : 0, debt === null ? (oe > 0 ? "Data utang tidak ada" : "Laba normal negatif, utang tidak tertutup laba") : `Utang jangka panjang lunas dengan ${debt.toFixed(1).replace(".", ",")} tahun laba; syarat maks. 4`);
      const cx = have("capex"), tot = cx.reduce((t, x) => t + x.ni, 0), cr = cx.length && tot > 0 ? cx.reduce((t, x) => t + x.capex, 0) / tot : null; add("Keuangan", "capex", "Tidak haus belanja modal", cx.length ? (cr === null ? 0 : cr <= .5 ? 1 : cr <= 1 ? .5 : 0) : null, cr === null ? (cx.length ? "Belanja modal tidak tertutup laba" : "Data tidak ada") : `Belanja modal ${p(cr)} dari laba; idealnya di bawah 50%`);
    }
    add("Keuangan", "nm", "Margin laba tebal", band(nm, .15, .08), nm === null ? "Data tidak ada" : `Laba bersih ${p(nm)} dari pendapatan; syarat 15%`);
    add("Harga", "mos", "Diskon dari nilai intrinsik", mos === null ? 0 : mos >= BF.mos ? 1 : mos >= 0 ? .5 : 0, mos === null ? `Nilai tidak bisa dihitung: ${why}` : mos >= 0 ? `Lebih murah ${p(mos)}; syarat 25%` : `Harga ${(s.price / iv).toFixed(1).replace(".", ",")}× nilai intrinsik`);

    const q = T.filter(x => x.grp !== "Harga" && x.st !== null), qs = q.reduce((t, x) => t + x.st, 0) / q.length, st = k => (T.find(x => x.k === k) || {}).st;
    const biz = why ? "gagal" : qs >= .75 && st("laba") > 0 && st("roe") > 0 && st("moat") !== 0 && st("paham") !== 0 ? "layak" : qs >= .6 ? "ragu" : "gagal";
    const open = st("moat") === null || st("paham") === null; // bagian yang tidak bisa dibaca dari angka belum dinilai
    const verdict = biz === "gagal" ? "TIDAK LAYAK" : biz === "ragu" ? "BELUM MEYAKINKAN" : mos >= BF.mos ? "LAYAK, HARGA MENARIK" : mos >= 0 ? "LAYAK, HARGA WAJAR" : "LAYAK, TERLALU MAHAL";
    return { iv, lo, hi, mos, buy: iv ? iv * (1 - BF.mos) : null, tests: T, q: qs, biz, open, ret, verdict, why, base: { oe: per(oe), g, r, cagr, cyc, n, from: y[0] && y[0].k, to: L.k } };
  }

  /* ---------- token ---------- */
  // Harga bStock mengikuti 1 saham; multiplier hanya menambah saldo pemegang, jadi tidak dipakai di sini.
  const premium = (tok, stock) => ok(tok) && tok > 0 && ok(stock) && stock > 0 ? tok / stock - 1 : null;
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
  const isHalf = ms => HALF.has(new Date(ms).toISOString().slice(0, 10)); // ms = tengah malam UTC tanggal sesi
  // Jam tutup sesi reguler terakhir yang sudah selesai.
  function lastClose(ms) {
    let t = Math.floor(ms / 3e5) * 3e5;
    if (phaseAt(t) === "buka") while (phaseAt(t) === "buka") t -= 3e5;
    for (let i = 0; i < 2100 && phaseAt(t) !== "buka"; i++) t -= 3e5;
    return t + 3e5;
  }
  function market(ms) {
    const phase = phaseAt(ms), m0 = Math.floor(ms / 6e4) * 6e4, want = phase === "buka" ? p => p !== "buka" : p => p === "buka";
    let t = m0;
    for (let i = 0; i < 2100 && !want(phaseAt(t)); i++) t += 3e5 - (t % 3e5);
    return { phase, next: t };
  }

  return { WEIGHTS, clamp, ok, BF, ownerEarn, intrinsic, buffett, sma, trend, maStreak, maSignals, risk, signals, fedOdds, treemap, lastClose, isHalf, trendScore, valueScore, growthScore, insiderScore, score, insiderKind, insiderSum, premium, liquidity, buyImpact, phaseAt, market };
});
