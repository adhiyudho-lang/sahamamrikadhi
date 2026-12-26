/* Mengambil data dan menulis data/stocks.json, data/insider.json, data/c/<TICKER>.json.
   Tanpa API key. Cepat: harga + token (tiap run). Berat: candle, fundamental, insider, volume token (maks. sekali per 18 jam, atau FULL=1).
   Bila sumber gagal, data lama dipertahankan bersama jam aslinya; tidak ada angka yang ditebak. */
const fs = require("fs"), path = require("path"), E = require("../engine.js");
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

/* ---------- token Binance ---------- */
async function tokens() {
  const [prod, rwa, alpha, t24] = await Promise.all([
    get(BW + "/asset/v2/public/asset-service/product/get-products?includeEtf=true"),
    get(BW + "/defi/v1/public/wallet-direct/buw/wallet/market/token/rwa/stock/detail/list/ai"),
    get(BW + "/defi/v1/public/wallet-direct/buw/wallet/cex/alpha/all/token/list"),
    get(BN + "/ticker/24hr")]);
  const live = new Map(prod.data.filter(p => (p.tags || []).includes("bStocks") && p.st === "TRADING").map(p => [p.s, p]));
  const px = new Map(t24.map(t => [t.symbol, t])), out = {};
  const slot = t => out[t] || (out[t] = []);
  for (const r of rwa.data) {
    // type 3 = bStocks. Hanya bursa US; bStocks saham Hong Kong tidak ikut.
    if (r.type !== 3 || r.chainId !== "56" || r.ec !== "US" || !live.has(r.cs)) continue;
    const p = px.get(r.cs);
    slot(r.ticker.replace(/[./]/g, "-")).push({ kind: "bstock", sym: r.symbol, pair: r.cs, name: live.get(r.cs).an, ca: r.contractAddress, mult: +r.multiplier, price: p ? +p.lastPrice : null, chg: p ? +p.priceChangePercent / 100 : null, vol24: p ? +p.quoteVolume : null, spread: p && +p.bidPrice ? +p.askPrice / +p.bidPrice - 1 : null });
  }
  for (const a of alpha.data) {
    const m = a.rwaInfo && a.rwaInfo.metaInfo;
    if (!/\(Ondo\)$/.test(a.name) || !m || a.offline || a.fullyDelisted) continue;
    slot(m.ticker.replace(/[./]/g, "-")).push({ kind: "ondo", sym: a.symbol, name: a.name, ca: a.contractAddress, mult: +a.rwaInfo.multiplier || 1, price: +a.price || null, chg: +a.percentChange24h / 100, vol24: +a.volume24h || 0, vol7: null, spread: null });
  }
  if (!live.size) throw new Error("daftar bStocks kosong");
  return out;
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
async function heavy(s) {
  const sym = encodeURIComponent(s.t);
  const ch = (await get(`${Y}/v8/finance/chart/${sym}?range=2y&interval=1d`)).chart.result[0], q = ch.indicators.quote[0];
  const c = (ch.timestamp || []).map((t, i) => [Math.floor(t / 86400) * 86400, q.open[i], q.high[i], q.low[i], q.close[i], q.volume[i]].map(r4)).filter(x => x.slice(1, 5).every(E.ok));
  if (c.length) { write(`c/${s.t}.json`, c.slice(-420)); Object.assign(s, E.trend(c.map(x => x[4])), { spark: c.slice(-60).map(x => r4(x[4])), bars: c.length }); for (const k of ["ma50", "ma200", "r5", "r21", "r126"]) s[k] = r4(s[k]); }
  const mods = s.etf ? "assetProfile,defaultKeyStatistics" : "assetProfile,financialData,defaultKeyStatistics,calendarEvents,insiderTransactions";
  const d = (await get(`${Y}/v10/finance/quoteSummary/${sym}?modules=${mods}&crumb=${encodeURIComponent(crumb)}`)).quoteSummary.result[0];
  const f = d.financialData || {}, k = d.defaultKeyStatistics || {}, a = d.assetProfile || {}, ev = (d.calendarEvents || {}).earnings || {};
  Object.assign(s, { sector: s.etf ? "ETF" : a.sector || "Lainnya", industry: s.etf ? k.category || null : a.industry || null, revG: num(f.revenueGrowth), opM: num(f.operatingMargins), beta: num(k.beta) ?? num(k.beta3Year), target: num(f.targetMeanPrice), analysts: num(f.numberOfAnalystOpinions), short: num(k.shortPercentOfFloat), epsEst: num(ev.earningsAverage) });
  if (s.etf) return null;
  return ((d.insiderTransactions || {}).transactions || []).map(x => ({ t: num(x.startDate) * 1000, k: E.insiderKind(x.transactionText), who: x.filerName, role: x.filerRelation, sh: num(x.shares), usd: num(x.value) })).filter(x => x.k && x.t > now - 185 * 864e5);
}
async function tokenVolume(tok) {
  const k = await get(`${BN}/klines?symbol=${tok.pair}&interval=1d&limit=8`), done = k.filter(c => c[6] < now).slice(-7);
  tok.vol7 = done.length ? done.reduce((a, c) => a + +c[7], 0) / done.length : null;
}

const LEV = /\b(2x|3x|-1x|-2x|-3x|ultra|ultrapro|bull|bear|leveraged?|inverse|short|daily target)\b/i;
(async () => {
  fs.mkdirSync(path.join(DIR, "c"), { recursive: true });
  const prev = read("stocks.json", { list: [] }), old = new Map(prev.list.map(s => [s.t, s])), insider = read("insider.json", { tx: {} });
  const core = JSON.parse(fs.readFileSync(path.join(__dirname, "../config/watchlist.json"), "utf8")).inti;
  let tok;
  try { [tok] = await Promise.all([tokens(), login()]); } catch (e) { warn(`Sumber utama gagal, data lama dipertahankan: ${e.message}`); return; }
  const syms = [...new Set([...core, ...Object.keys(tok)])];
  let q;
  try { q = await quotes([...syms, "^VIX", "^GSPC", "^IXIC", "^TNX"]); } catch (e) { warn(`Harga Yahoo gagal, data lama dipertahankan: ${e.message}`); return; }

  const list = [];
  for (const t of syms) {
    const y = q[t], o = old.get(t) || {};
    if (!y || !E.ok(y.regularMarketPrice)) { if (o.t) list.push({ ...o, tok: tok[t] || [], stale: true }); else warn(`${t}: tidak ada harga di Yahoo`); continue; }
    // harga acuan = perdagangan terakhir, termasuk pre-market dan after-hours
    const seen = [[y.regularMarketTime, y.regularMarketPrice], [y.preMarketTime, y.preMarketPrice], [y.postMarketTime, y.postMarketPrice]].filter(x => x[0] && E.ok(x[1])).sort((a, b) => b[0] - a[0])[0];
    const etf = y.quoteType === "ETF", name = y.longName || y.shortName || t, bars = o.bars || 0;
    const s = { ...o, t, stale: undefined, name, etf, lev: etf && LEV.test(name), core: core.includes(t), price: y.regularMarketPrice, chg: E.ok(y.regularMarketChangePercent) ? y.regularMarketChangePercent / 100 : null, at: y.regularMarketTime * 1000, ref: seen[1], refAt: seen[0] * 1000,
      vol: num(y.regularMarketVolume), volAvg: num(y.averageDailyVolume3Month), mcap: num(etf ? y.netAssets : y.marketCap), hi52: num(y.fiftyTwoWeekHigh), lo52: num(y.fiftyTwoWeekLow),
      pe: num(y.trailingPE), peFwd: num(y.forwardPE), epsFwd: num(y.epsForward), yld: num(y.trailingAnnualDividendYield), earn: !etf && y.earningsTimestampStart ? y.earningsTimestampStart * 1000 : null, earnEst: !!y.isEarningsDateEstimate, bars };
    s.tok = (tok[t] || []).map(k => ({ ...k, vol7: ((o.tok || []).find(z => z.sym === k.sym) || {}).vol7 ?? null })).sort((a, b) => a.kind.localeCompare(b.kind));
    list.push(s);
  }

  let heavyAt = prev.heavyAt || 0;
  const all = process.env.FULL === "1" || now - heavyAt > 18 * 36e5, todo = all ? list : list.filter(s => !s.bars);
  if (todo.length) {
    const bad = await pool(todo, 5, async s => { const tx = await heavy(s); if (tx) insider.tx[s.t] = tx; else delete insider.tx[s.t]; s.fAt = now; });
    const bs = todo.flatMap(s => s.tok.filter(k => k.kind === "bstock")), bad2 = await pool(bs.map(k => Object.assign(k, { t: k.sym })), 5, tokenVolume);
    bs.forEach(k => delete k.t);
    [...bad, ...bad2].forEach(m => warn(m));
    if (all && bad.length < todo.length / 2) { heavyAt = now; insider.at = now; }
  }
  const spy = list.find(s => s.t === "SPY"), keep = new Set(list.map(s => s.t));
  for (const t in insider.tx) if (!keep.has(t)) delete insider.tx[t];
  for (const s of list) {
    s.ins = insider.tx[s.t] ? E.insiderSum(insider.tx[s.t], now) : null;
    s.score = E.score(s, s.ins, spy && spy.r126);
    for (const k of s.tok) { k.prem = r4(E.premium(k.price, k, s.ref)); k.liq = E.liquidity(k.kind === "ondo" ? k.vol24 : k.vol7, k.spread); }
  }
  const idx = Object.fromEntries([["vix", "^VIX"], ["spx", "^GSPC"], ["ndq", "^IXIC"], ["us10y", "^TNX"]].filter(([, y]) => q[y]).map(([k, y]) => [k, { v: q[y].regularMarketPrice, chg: q[y].regularMarketChangePercent / 100, at: q[y].regularMarketTime * 1000 }]));
  write("stocks.json", { at: now, heavyAt, idx, list });
  write("insider.json", insider);
  const n = k => list.filter(s => s.tok.some(x => x.kind === k)).length;
  console.log(`${list.length} saham/ETF · bStocks ${n("bstock")} · Ondo ${n("ondo")} · berskor ${list.filter(s => s.score).length} · data berat ${all ? "diperbarui" : "dipakai ulang"}`);
})().catch(e => { console.error(e); process.exit(1); });
