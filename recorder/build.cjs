/* Mengambil data dan menulis data/stocks.json, data/insider.json, data/c/<TICKER>.json.
   Tanpa API key. Cepat: harga + token (tiap run). Berat: candle, fundamental, insider, volume token (maks. sekali per 18 jam, atau FULL=1).
   Bila sumber gagal, data lama dipertahankan bersama jam aslinya; tidak ada angka yang ditebak. */
const fs = require("fs"), path = require("path"), E = require("../engine.js"), { parseToko, parseFng, parseCandles, parseSec, parseYahooYears, mergeYears, YT } = require("./parse.cjs");
const DIR = path.join(__dirname, "..", "data"), now = Date.now();
const UA = { "user-agent": "Mozilla/5.0" };
const Y = "https://query1.finance.yahoo.com", BN = "https://data-api.binance.vision/api/v3", BW = "https://www.binance.com/bapi";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { return d; } };
const write = (f, o) => fs.writeFileSync(path.join(DIR, f), JSON.stringify(o));
const warn = m => console.log(`::warning::${m}`);
const num = x => { const v = x && typeof x === "object" ? x.raw : x; return typeof v === "number" && Number.isFinite(v) ? v : null; };
const r4 = x => E.ok(x) ? +x.toPrecision(7) : null;

let cookie = "", crumb = "";
async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...(url.startsWith(Y) && cookie ? { cookie } : {}) }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { final: r.status === 404 || r.status === 400 });
      return await r.json();
    } catch (e) { if (i >= tries || e.final) throw new Error(`${new URL(url).pathname}: ${e.message}`); await sleep(1500 * i); }
  }
}
async function pool(items, n, fn) {
  let i = 0, bad = [];
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const x = items[i++]; try { await fn(x); } catch (e) { bad.push(`${x.t || x}: ${e.message}`); } } }));
  return bad;
}
async function login() {
  for (let i = 0; i < 4; i++) {
    if (i) await sleep(4000 * i);
    const r = await fetch("https://fc.yahoo.com", { headers: UA, redirect: "manual" });
    cookie = r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    const c = await fetch(`https://query${1 + i % 2}.finance.yahoo.com/v1/test/getcrumb`, { headers: { ...UA, cookie } });
    crumb = (await c.text()).trim();
    if (c.ok && crumb && crumb.length < 30 && !/\s|</.test(crumb)) return;
  }
  throw new Error("crumb Yahoo tidak didapat");
}

/* ---------- token: bStocks Binance yang sudah diumumkan tersedia di Tokocrypto ---------- */
async function tokens(toko) {
  const [prod, rwa, t24] = await Promise.all([
    get(BW + "/asset/v2/public/asset-service/product/get-products?includeEtf=true"),
    get(BW + "/defi/v1/public/wallet-direct/buw/wallet/market/token/rwa/stock/detail/list/ai"),
    get(BN + "/ticker/24hr")]);
  const live = new Set(prod.data.filter(p => (p.tags || []).includes("bStocks") && p.st === "TRADING").map(p => p.s));
  if (!live.size) throw new Error("daftar bStocks kosong");
  // type 3 = bStocks; hanya bursa US
  const us = rwa.data.filter(r => r.type === 3 && r.chainId === "56" && r.ec === "US" && live.has(r.cs)), px = new Map(t24.map(t => [t.symbol, t]));
  if (now - (toko.at || 0) > 18 * 36e5 || process.env.FULL === "1") {
    try { await refreshToko(toko, us.map(r => r.symbol)); } catch (e) { warn(`Pengumuman Tokocrypto gagal dibaca, daftar ${toko.at ? new Date(toko.at).toISOString().slice(0, 10) : "awal"} dipakai: ${e.message}`); }
  }
  const out = {};
  for (const r of us) {
    const i = toko.list[r.symbol], p = px.get(r.cs);
    if (!i) continue;
    out[r.ticker.replace(/[./]/g, "-")] = { sym: r.symbol, pair: r.cs, since: i.since, about: i.about, url: i.url, guide: i.guide, price: p ? +p.lastPrice : null, chg: p ? +p.priceChangePercent / 100 : null, vol24: p ? +p.quoteVolume : null, spread: p && +p.bidPrice ? +p.askPrice / +p.bidPrice - 1 : null };
  }
  if (!Object.keys(out).length) throw new Error("daftar Tokocrypto kosong");
  return out;
}
async function refreshToko(toko, syms) {
  const url = (q, p) => `https://support.tokocrypto.com/api/v2/help_center/articles/search.json?query=${encodeURIComponent(q)}&per_page=50&page=${p}`, seen = new Map();
  for (const q of ["bStocks", "Tokenized Stocks", "Tambahkan Tokenized Stocks Baru", "delisting Tokenized Stocks"]) for (let p = 1; p <= 3; p++) {
    const j = await get(url(q, p));
    for (const a of j.results || []) seen.set(a.id, a);
    if (!j.next_page) break;
  }
  const list = parseToko([...seen.values()], syms);
  // pencarian bisa terpotong: token lama tetap ada kecuali ada pengumuman delisting
  for (const [k, v] of Object.entries(list.on)) toko.list[k] = { ...toko.list[k], ...v };
  for (const k of list.off) delete toko.list[k];
  if (Object.keys(list.on).length) { toko.at = now; write("toko.json", toko); } else throw new Error("tidak ada pengumuman yang cocok");
}

/* ---------- sentimen, suku bunga, indeks, sektor ---------- */
const SECT = { XLK: "Teknologi", XLC: "Komunikasi", XLY: "Konsumsi sekunder", XLP: "Konsumsi pokok", XLV: "Kesehatan", XLF: "Keuangan", XLI: "Industri", XLE: "Energi", XLB: "Bahan baku", XLU: "Utilitas", XLRE: "Properti" };
const IDX = { spx: "^GSPC", ndq: "^IXIC", dow: "^DJI", vix: "^VIX", us10y: "^TNX" };
async function macro(prev) {
  const m = { ...prev }, part = async (n, f) => { try { m[n] = { at: now, ...(await f()) }; } catch (e) { warn(`${n} gagal, data lama dipakai: ${e.message}`); } };
  await Promise.all([
    part("fng", async () => {
      const r = await fetch("https://feargreedmeter.com/", { headers: UA, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return parseFng(await r.text());
    }),
    part("fomc", async () => {
      const [k, ny] = await Promise.all([get("https://api.elections.kalshi.com/trade-api/v2/events?series_ticker=KXFEDDECISION&status=open&with_nested_markets=true"), get("https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json")]);
      const cal = JSON.parse(fs.readFileSync(path.join(__dirname, "../config/calendar.json"), "utf8")).events.filter(e => e.kind === "fomc"), rate = ny.refRates[0];
      const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"], meets = [];
      for (const c of cal) {
        const t = Date.parse(`${c.day}T${c.time}:00+07:00`), d = new Date(t - 5 * 36e5), id = `KXFEDDECISION-${String(d.getUTCFullYear()).slice(2)}${MON[d.getUTCMonth()]}`, ev = k.events.find(e => e.event_ticker === id);
        if (t < now || !ev) continue;
        const odds = E.fedOdds(ev.markets); if (odds) meets.push({ t, ...odds, vol: ev.markets.reduce((a, x) => a + (+x.volume_fp || 0), 0) });
      }
      if (!meets.length) throw new Error("tidak ada pertemuan yang cocok");
      return { lo: rate.targetRateFrom, hi: rate.targetRateTo, meets: meets.slice(0, 4) };
    }),
    part("mkt", async () => {
      const all = [...Object.values(IDX), ...Object.keys(SECT)], j = await get(`${Y}/v7/finance/spark?symbols=${encodeURIComponent(all.join(","))}&range=1y&interval=1d`), by = {};
      for (const x of j.spark.result) { const r = x.response[0]; by[x.symbol] = { v: r.meta.regularMarketPrice, at: r.meta.regularMarketTime * 1000, c: r.indicators.quote[0].close.filter(E.ok) }; }
      if (!by["^GSPC"] || by["^GSPC"].c.length < 200) throw new Error("data S&P 500 tidak lengkap");
      const one = b => ({ v: r4(b.v), at: b.at, chg: r4(b.c.at(-1) / b.c.at(-2) - 1), chgM: r4(b.c.at(-1) / b.c.at(-22) - 1) });
      const idx = {}; for (const [k, y] of Object.entries(IDX)) if (by[y] && by[y].c.length > 60) idx[k] = { ...one(by[y]), h: by[y].c.slice(-66).map(r4), ma50: r4(E.sma(by[y].c, 50)), ma200: r4(E.sma(by[y].c, 200)) };
      return { idx, sect: Object.entries(SECT).filter(([t]) => by[t] && by[t].c.length > 22).map(([t, n]) => ({ t, n, ...one(by[t]) })) };
    })]);
  return m;
}

/* ---------- Yahoo ---------- */
async function quotes(list) {
  const out = {};
  for (let i = 0; i < list.length; i += 50) {
    const j = await get(`${Y}/v7/finance/quote?symbols=${encodeURIComponent(list.slice(i, i + 50).join(","))}&crumb=${encodeURIComponent(crumb)}`);
    for (const q of j.quoteResponse.result) out[q.symbol] = q;
  }
  return out;
}
// lama di atas/bawah MA200 dan tandanya, dari sesi yang sudah selesai
function maState(c) {
  const last = E.lastClose(now), d = c.filter(x => x[0] * 1000 < last);
  return { mad: E.maStreak(d), sig: E.maSignals(d) };
}
// volume US$ sesi terakhir yang sudah selesai, dibanding sesi sebelumnya
function dayVol(c) {
  const last = E.lastClose(now), d = c.filter(x => x[0] * 1000 < last && x[5] > 0), a = d.at(-1), b = d.at(-2);
  return a ? { volD: r4(a[4] * a[5]), volChg: b ? r4(a[4] * a[5] / (b[4] * b[5]) - 1) : null, volDay: a[0] * 1000, volHalf: E.isHalf(a[0] * 1000) } : {};
}
async function heavy(s) {
  const sym = encodeURIComponent(s.t);
  const ch = (await get(`${Y}/v8/finance/chart/${sym}?range=2y&interval=1d`)).chart.result[0];
  const c = parseCandles(ch).map(x => x.map((v, j) => j ? r4(v) : v));
  if (c.length) { write(`c/${s.t}.json`, c.slice(-420)); Object.assign(s, E.trend(c.map(x => x[4])), E.risk(c.map(x => x[4])), dayVol(c), maState(c), { spark: c.slice(-60).map(x => r4(x[4])), bars: c.length }); for (const k of ["ma50", "ma200", "r5", "r21", "r126", "vola", "mdd"]) s[k] = r4(s[k]); }
  const mods = s.etf ? "assetProfile,defaultKeyStatistics" : "assetProfile,financialData,defaultKeyStatistics,calendarEvents,insiderTransactions";
  const d = (await get(`${Y}/v10/finance/quoteSummary/${sym}?modules=${mods}&crumb=${encodeURIComponent(crumb)}`)).quoteSummary.result[0];
  const f = d.financialData || {}, k = d.defaultKeyStatistics || {}, a = d.assetProfile || {}, ev = (d.calendarEvents || {}).earnings || {};
  Object.assign(s, { sector: s.etf ? "ETF" : a.sector || "Lainnya", industry: s.etf ? k.category || null : a.industry || null, revG: num(f.revenueGrowth), opM: num(f.operatingMargins), beta: num(k.beta) ?? num(k.beta3Year), target: num(f.targetMeanPrice), analysts: num(f.numberOfAnalystOpinions), short: num(k.shortPercentOfFloat), epsEst: num(ev.earningsAverage) });
  if (s.etf) return null;
  return ((d.insiderTransactions || {}).transactions || []).map(x => ({ t: num(x.startDate) * 1000, k: E.insiderKind(x.transactionText), who: x.filerName, role: x.filerRelation, sh: num(x.shares), usd: num(x.value) })).filter(x => x.k && x.t > now - 185 * 864e5);
}
/* ---------- laporan keuangan tahunan untuk valuasi ala Buffett: SEC (riwayat panjang) + Yahoo (4 tahun terakhir) ---------- */
async function fund(s, bf, over) {
  const o = bf.T[s.t] || {}, sym = encodeURIComponent(s.t), span = "period1=1262304000&period2=" + Math.ceil(now / 1000);
  const types = [...Object.values(YT).map(x => "annual" + x), "trailingNetIncomeCommonStockholders"], ts = [];
  for (let i = 0; i < types.length; i += 7) ts.push(...(await get(`${Y}/ws/fundamentals-timeseries/v1/finance/timeseries/${sym}?type=${types.slice(i, i + 7).join(",")}&${span}`)).timeseries.result);
  const yh = parseYahooYears(ts); if (!yh.cur) { bf.T[s.t] = { at: now, y: [] }; return; }
  let cik = over[s.t] || o.cik;
  if (!cik) { const j = await get(`${Y}/v10/finance/quoteSummary/${sym}?modules=secFilings&crumb=${encodeURIComponent(crumb)}`), m = /sec-filings\/0*(\d{4,10})\//.exec(JSON.stringify(j)); cik = m && m[1]; }
  let sec = {};
  if (cik) { try { const r = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik.padStart(10, "0")}.json`, { headers: { "user-agent": "stock-dashboard/1.0" }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error("HTTP " + r.status); sec = parseSec(await r.json(), yh.cur); } catch (e) { if (o.y && o.y.length) throw new Error("SEC " + e.message); warn(`${s.t}: riwayat SEC tidak ada (${e.message})`); } await sleep(300); }
  const y = mergeYears(sec, yh.by), first = y.find(x => x.d);
  let px0 = null;
  if (first) { const c = (await get(`${Y}/v8/finance/chart/${sym}?range=10y&interval=1mo`)).chart.result[0], q = c.indicators.quote[0].close, t = Date.parse(first.d) / 1000, i = (c.timestamp || []).findIndex((x, i) => x >= t - 3 * 864e2 && E.ok(q[i])); if (i >= 0 && c.timestamp[i] - t < 70 * 86400) px0 = { k: first.k, p: r4(q[i]) }; }
  bf.T[s.t] = { at: now, cik, cur: yh.cur, y, ttm: yh.ttm && y.length && y.at(-1).d && yh.ttm.d > y.at(-1).d ? yh.ttm : null, px0 };
}
async function funds(list, over) {
  const bf = read("bf.json", { T: {}, fx: {} }), st = list.filter(s => !s.etf), todo = st.filter(s => !bf.T[s.t] || now - bf.T[s.t].at > 7 * 864e5 || process.env.FULL === "1");
  if (todo.length) (await pool(todo, 4, s => fund(s, bf, over))).forEach(m => warn("Keuangan " + m));
  const keep = new Set(st.map(s => s.t)); for (const t in bf.T) if (!keep.has(t)) delete bf.T[t];
  for (const c of new Set(Object.values(bf.T).map(x => x.cur).filter(Boolean))) { if (c === "USD") { bf.fx.USD = 1; continue; } try { const m = (await get(`${Y}/v8/finance/chart/${c}USD=X?range=5d&interval=1d`)).chart.result[0].meta; bf.fx[c] = m.regularMarketPrice; } catch (e) { warn(`Kurs ${c}: ${e.message}`); } }
  write("bf.json", bf); return Object.values(bf.T).filter(x => x.y.length >= 8).length;
}
async function tokenVolume(tok) {
  const k = await get(`${BN}/klines?symbol=${tok.pair}&interval=1d&limit=8`), done = k.filter(c => c[6] < now).slice(-7);
  tok.vol7 = done.length ? done.reduce((a, c) => a + +c[7], 0) / done.length : null;
}

// kode bursa Yahoo -> TradingView
const EXCH = { NMS: "NASDAQ", NGM: "NASDAQ", NCM: "NASDAQ", NYQ: "NYSE", PCX: "AMEX", ASE: "AMEX", BTS: "CBOE" };
const LEV = /\b(2x|3x|-1x|-2x|-3x|ultra|ultrapro|bull|bear|leveraged?|inverse|short|daily target)\b/i;
(async () => {
  fs.mkdirSync(path.join(DIR, "c"), { recursive: true });
  const prev = read("stocks.json", { list: [] }), old = new Map(prev.list.map(s => [s.t, s])), insider = read("insider.json", { tx: {} });
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "../config/watchlist.json"), "utf8")), core = cfg.inti;
  let tok;
  const toko = read("toko.json", { list: {} });
  try { [tok] = await Promise.all([tokens(toko), login()]); } catch (e) { warn(`Sumber utama gagal, data lama dipertahankan: ${e.message}`); return; }
  const syms = Object.keys(tok);
  let q, mac;
  try { [q, mac] = await Promise.all([quotes(syms), macro(prev.macro || {})]); } catch (e) { warn(`Harga Yahoo gagal, data lama dipertahankan: ${e.message}`); return; }

  const list = [];
  for (const t of syms) {
    const y = q[t], o = old.get(t) || {};
    if (!y || !E.ok(y.regularMarketPrice)) { if (o.t) list.push({ ...o, tok: tok[t], stale: true }); else warn(`${t}: tidak ada harga di Yahoo`); continue; }
    // harga acuan = perdagangan terakhir, termasuk pre-market dan after-hours
    const seen = [[y.regularMarketTime, y.regularMarketPrice], [y.preMarketTime, y.preMarketPrice], [y.postMarketTime, y.postMarketPrice]].filter(x => x[0] && E.ok(x[1])).sort((a, b) => b[0] - a[0])[0];
    const etf = y.quoteType === "ETF", name = y.longName || y.shortName || t, bars = o.bars || 0;
    const s = { ...o, t, stale: undefined, name, ex: EXCH[y.exchange] || null, etf, lev: etf && LEV.test(name), core: core.includes(t), price: y.regularMarketPrice, chg: E.ok(y.regularMarketChangePercent) ? y.regularMarketChangePercent / 100 : null, at: y.regularMarketTime * 1000, ref: seen[1], refAt: seen[0] * 1000,
      vol: num(y.regularMarketVolume), volAvg: num(y.averageDailyVolume3Month), mcap: num(etf ? y.netAssets : y.marketCap), hi52: num(y.fiftyTwoWeekHigh), lo52: num(y.fiftyTwoWeekLow),
      pe: num(y.trailingPE), peFwd: num(y.forwardPE), epsFwd: num(y.epsForward), yld: num(y.trailingAnnualDividendYield), earn: !etf && y.earningsTimestampStart ? y.earningsTimestampStart * 1000 : null, earnEst: !!y.isEarningsDateEstimate, bars };
    s.tok = { ...tok[t], vol7: (o.tok || {}).vol7 ?? null };
    list.push(s);
  }

  let heavyAt = prev.heavyAt || 0;
  const closed = E.lastClose(now) + 12e5; // data harian diambil ulang 20 menit setelah tiap sesi tutup
  const all = process.env.FULL === "1" || (heavyAt < closed && now >= closed) || now - heavyAt > 26 * 36e5, todo = all ? list : list.filter(s => !s.bars || !("mad" in s) || (s.volDay || 0) < Math.floor((closed - 12e5) / 864e5) * 864e5 && now >= closed);
  if (todo.length) {
    const bad = await pool(todo, 5, async s => { const tx = await heavy(s); if (tx) insider.tx[s.t] = tx; else delete insider.tx[s.t]; s.fAt = now; });
    const bad2 = await pool(todo, 5, s => tokenVolume(s.tok));
    [...bad, ...bad2].forEach(m => warn(m));
    if (all && bad.length < todo.length / 2) { heavyAt = now; insider.at = now; }
  }
  const spy = list.find(s => s.t === "SPY"), keep = new Set(list.map(s => s.t));
  for (const t in insider.tx) if (!keep.has(t)) delete insider.tx[t];
  for (const s of list) {
    s.ins = insider.tx[s.t] ? E.insiderSum(insider.tx[s.t], now) : null;
    s.score = E.score(s, s.ins, spy && spy.r126);
    s.tok.prem = r4(E.premium(s.tok.price, s.ref)); s.tok.liq = E.liquidity(s.tok.vol7, s.tok.spread);
    s.kind = s.etf ? s.lev ? "Leverage/inverse" : cfg.jenisEtf[s.t] || "Tematik" : null;
  }
  for (const f of fs.readdirSync(path.join(DIR, "c"))) if (!keep.has(f.replace(/\.json$/, ""))) fs.unlinkSync(path.join(DIR, "c", f));
  const long = await funds(list, JSON.parse(fs.readFileSync(path.join(__dirname, "../config/buffett.json"), "utf8")).cik);
  write("stocks.json", { at: now, heavyAt, tokoAt: toko.at, macro: mac, list });
  write("insider.json", insider);
  console.log(`${list.length} saham/ETF di Tokocrypto · berskor ${list.filter(s => s.score).length} · F&G ${mac.fng && mac.fng.v} · FOMC ${mac.fomc && Math.round(mac.fomc.meets[0].hike * 100)}% naik · riwayat laba ≥ 8 tahun: ${long} · data harian ${all ? "diperbarui" : "dipakai ulang"}`);
})().catch(e => { console.error(e); process.exit(1); });
