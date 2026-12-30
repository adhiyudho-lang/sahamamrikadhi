/* Membaca teks: pengumuman Tokocrypto (API pusat bantuan) dan halaman Fear & Greed. Tanpa jaringan, supaya bisa dites. */
const ENT = { amp: "&", nbsp: " ", quot: '"', lt: "<", gt: ">", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”" };
const text = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : ENT[n] ?? " ").replace(/\s+/g, " ").trim();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "Tentang Adobe Tokenized Stocks ($ADBEB) … " -> maksimal dua kalimat, sampai "Underlying Asset:" atau bagian berikutnya
function about(t, sym) {
  const m = new RegExp(`Tentang [^()]{2,90}\\(\\s*\\$?${sym}\\s*\\)\\s*:?\\s*(.+?)(?=\\s*(?:Underlying Asset|Sector/Narrative|Network|Trading Pair|Website|Source|Sumber|Kontrak|Tentang [A-Z0-9][^()]{2,90}\\(\\s*\\$?[A-Z]+B\\s*\\))|$)`).exec(t);
  if (!m) return null;
  const s = m[1].replace(/\s+([.,)])/g, "$1").match(/.+?[a-z0-9)%”"]\.(?=\s[A-Z$]|$)/g) || [m[1]];
  let o = s[0].trim();
  if (s[1] && o.length + s[1].length < 420) o += " " + s[1].trim();
  return o.length > 40 && o.length < 600 ? o : null;
}
function parseToko(articles, syms) {
  const on = {}, off = new Set();
  for (const a of articles.slice().sort((x, y) => x.created_at.localeCompare(y.created_at))) {
    if (!/tokenized|bstocks/i.test(a.title)) continue;
    const t = text(a.title + " . " + a.body), has = s => new RegExp(`(?<![A-Z])${esc(s)}(?![A-Z])`).test(t);
    if (/^apa itu/i.test(a.title)) { for (const s of syms) if (on[s] && new RegExp(`\\(\\$?${s}\\)|token ${s}`).test(a.title)) on[s].guide = a.html_url; continue; }
    if (/delist|menghapus|penghapusan|penghentian perdagangan/i.test(a.title)) { for (const s of syms) if (has(s)) { off.add(s); delete on[s]; } continue; }
    if (!/tambahkan|listing|hadirkan|daftar tokenized/i.test(a.title)) continue;
    for (const s of syms) if (has(s)) {
      off.delete(s);
      const o = on[s] || (on[s] = { since: a.created_at.slice(0, 10), url: a.html_url }), d = about(t, s);
      if (d && !o.about) { o.about = d; o.url = a.html_url; }
    }
  }
  return { on, off: [...off] };
}
function parseFng(html) {
  const t = text(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")), n = (l) => { const m = new RegExp(`${l}\\s+(?:Extreme Fear|Fear|Neutral|Greed|Extreme Greed)\\s+(\\d{1,3})\\b`).exec(t); return m && +m[1] <= 100 ? +m[1] : null; };
  const v = n("Now"), head = /Fear and Greed Index: (\d{1,3}) \(/.exec(html);
  if (v === null || !head || +head[1] !== v) throw new Error("nilai Fear & Greed tidak terbaca");
  return { v, d1: n("Yesterday"), w1: n("1 Week Ago"), m1: n("1 Month Ago") };
}
// Candle harian Yahoo -> [tengah malam UTC, o,h,l,c,v]. Beberapa jam setelah tutup, close hari terakhir masih null: diambil dari meta.
function parseCandles(ch) {
  const q = ch.indicators.quote[0], m = ch.meta || {}, day = t => Math.floor(t / 86400) * 86400, T = ch.timestamp || [], last = T.length - 1, num = Number.isFinite;
  return T.map((t, i) => {
    const x = [day(t), q.open[i], q.high[i], q.low[i], q.close[i], q.volume[i]];
    if (i === last && !num(x[4]) && num(m.regularMarketPrice) && day(m.regularMarketTime) === x[0]) {
      const p = x[4] = m.regularMarketPrice;
      if (!num(x[1])) x[1] = p;
      if (!num(x[2])) x[2] = Math.max(p, x[1], num(m.regularMarketDayHigh) ? m.regularMarketDayHigh : p);
      if (!num(x[3])) x[3] = Math.min(p, x[1], num(m.regularMarketDayLow) ? m.regularMarketDayLow : p);
      if (!num(x[5]) && num(m.regularMarketVolume)) x[5] = m.regularMarketVolume;
    }
    return x;
  }).filter(x => x.slice(1, 5).every(num));
}
// Laba dan modal tahunan dari SEC companyfacts (10-K/20-F). cur = mata uang laporan dari Yahoo.
const yearKey = d => new Date(Date.parse(d) - 15 * 864e5).getUTCFullYear(); // tahun buku yang tutup awal Januari/September tetap satu kunci
function parseSec(j, cur) {
  const TAG = { ni: ["NetIncomeLossAvailableToCommonStockholdersBasic", "NetIncomeLoss", "ProfitLoss", "ProfitLossAttributableToOwnersOfParent"], eq: ["StockholdersEquity", "EquityAttributableToOwnersOfParent", "Equity"], rev: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet", "Revenue"] }, by = {};
  for (const [f, tags] of Object.entries(TAG)) for (const tag of tags) for (const ns of ["us-gaap", "ifrs-full"]) {
    const u = ((j.facts[ns] || {})[tag] || { units: {} }).units[cur]; if (!u) continue;
    const m = {};
    for (const x of u) { if (!/^(10-K|20-F|40-F)/.test(x.form)) continue; if (x.start) { const d = (Date.parse(x.end) - Date.parse(x.start)) / 864e5; if (d < 350 || d > 380) continue; } else if (f !== "eq") continue; const k = yearKey(x.end); if (!m[k] || x.end > m[k][0] || (x.end === m[k][0] && x.filed >= m[k][1])) m[k] = [x.end, x.filed, x.val]; }
    for (const k in m) { const o = by[k] || (by[k] = { k: +k }); if (o[f] === undefined) o[f] = m[k][2]; }
  }
  return by;
}
const YT = { ni: "NetIncomeCommonStockholders", eq: "StockholdersEquity", rev: "OperatingRevenue", rev2: "TotalRevenue", gp: "GrossProfit", da: "ReconciledDepreciation", capex: "CapitalExpenditure", ocf: "OperatingCashFlow", sbc: "StockBasedCompensation", ltd: "LongTermDebt", ic: "InvestedCapital", sh: "OrdinarySharesNumber", div: "CashDividendsPaid", buy: "RepurchaseOfCapitalStock" };
function parseYahooYears(results) {
  const by = {}, ttm = {}; let cur = null;
  for (const r of results) {
    const t = r.meta.type[0], a = (r[t] || []).filter(x => x && x.reportedValue && Number.isFinite(x.reportedValue.raw)), f = Object.keys(YT).find(k => t === "annual" + YT[k]);
    if (t === "trailingNetIncomeCommonStockholders" && a.length) { const x = a.sort((p, q) => p.asOfDate.localeCompare(q.asOfDate)).at(-1); ttm.ni = x.reportedValue.raw; ttm.d = x.asOfDate; }
    if (f) for (const x of a) { const k = yearKey(x.asOfDate), o = by[k] || (by[k] = { k, d: x.asOfDate }); o[f] = ["capex", "div", "buy"].includes(f) ? Math.abs(x.reportedValue.raw) : x.reportedValue.raw; if (f === "ni") cur = x.currencyCode; }
  }
  for (const o of Object.values(by)) { if (o.rev2 !== undefined) o.rev = o.rev2; delete o.rev2; }
  return { by, ttm: ttm.ni === undefined ? null : ttm, cur };
}
// Gabungkan: Yahoo untuk tahun terbaru (lebih lengkap), SEC untuk riwayat panjang. Hanya tahun berurutan sampai yang terbaru.
function mergeYears(sec, yh) {
  const all = { ...sec }; for (const k in yh) all[k] = { ...sec[k], ...yh[k] };
  const out = []; for (let k = Math.max(...Object.keys(all).filter(k => Number.isFinite(all[k].ni)).map(Number)); all[k] && Number.isFinite(all[k].ni) && out.length < 11; k--) out.unshift(all[k]);
  return out;
}
module.exports = { YT, parseSec, parseYahooYears, mergeYears, text, parseToko, parseFng, parseCandles };
