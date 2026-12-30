/* Adhi Stock Terminal: tampilan. Hitungan ada di engine.js, data dari data/*.json (dibuat recorder/build.cjs),
   harga token live langsung dari Binance Spot di browser. */
(() => {
const E = ENGINE, $ = id => document.getElementById(id), ok = E.ok;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 2) => x.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = x => ok(x) ? "$" + nf(x, 2) : "–";
const big = x => { if (!ok(x)) return "–"; const a = Math.abs(x); for (const [v, u] of [[1e12, " trl"], [1e9, " mlr"], [1e6, " jt"], [1e3, " rb"]]) if (a >= v) return "$" + nf(x / v, x / v >= 100 ? 0 : 1) + u; return "$" + nf(x, 0); };
const pct = (x, d = 1, sign = true) => ok(x) ? (sign && x > 0 ? "+" : "") + nf(x * 100, d).replace("-", "−") + "%" : "–";
const cls = x => !ok(x) || Math.abs(x) < 5e-5 ? "" : x > 0 ? "up" : "down";
const P = (x, d) => `<span class="${cls(x)}">${pct(x, d)}</span>`;
const wib = (t, o) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o }).format(t);
const jam = t => wib(t, { hour: "2-digit", minute: "2-digit" }) + " WIB", tgl = t => wib(t, { day: "numeric", month: "short", year: "numeric" });
const tglJam = t => wib(t, { weekday: "short", day: "numeric", month: "short" }) + " " + jam(t);
const etDay = (t, o) => new Intl.DateTimeFormat("id-ID", { timeZone: "America/New_York", ...o }).format(t);
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 60 ? `${m} menit lalu` : m < 2880 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`; };
const PHASE = { buka: "Bursa US buka", pre: "Pre-market", after: "After-hours", tutup: "Bursa US tutup" };

let D, INS, CAL, by, tab = "home", live = {}, wsUp = false, chart;
const S = { q: "", sec: "", src: "", only: "", sort: ["score", -1], tq: "", tf: "", tsort: "vol", ik: "buy", icore: false, more: {}, hm: "", sk: "", ma: true, macore: true, fk: "etf", ev: "inti" };

/* ---------- token ---------- */
const tokPx = k => k.pair && live[k.pair] ? live[k.pair].p : k.price;
const tokChg = k => k.pair && live[k.pair] ? live[k.pair].c : k.chg;
// Selisih live hanya sah bila harga saham acuannya masih yang terbaru: data < 20 menit, atau bursa tutup sejak data diambil.
function refFresh() { const n = Date.now(); return n - D.at < 12e5 || (E.phaseAt(n) === "tutup" && E.phaseAt(D.at) === "tutup" && E.market(D.at).next > n); }
const prem = s => refFresh() ? E.premium(tokPx(s.tok), s.ref) : s.tok.prem;
const LIQ = { likuid: "buy", cukup: "neu", tipis: "sell" };
const liqChip = k => k.liq ? `<span class="chip ${LIQ[k.liq]}">${{ likuid: "Likuid", cukup: "Cukup likuid", tipis: "Tipis" }[k.liq]}</span>` : "";
const tokUrl = k => `https://www.tokocrypto.com/id/trade/${k.sym}_USDT`;
const tvUrl = s => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent((s.ex ? s.ex + ":" : "") + s.t.replace("-", "."))}`;
const vma = s => ok(s.ma200) ? s.price / s.ma200 - 1 : null;

/* ---------- potongan tampilan ---------- */
const scr = s => s.score ? `<span class="scr ${s.score.label}" title="Skor ${s.score.total} · ${s.score.label}">${s.score.total}</span>${s.etf ? `<span class="sub">tren saja</span>` : ""}` : `<span class="scr" title="Tidak diberi skor">–</span>`;
// Skor ETF hanya dari tren, tidak sebanding dengan saham: diurutkan di bawahnya.
const rank = s => s.score ? s.score.total - (s.etf ? 1000 : 0) : null;
// Logo dari folder logos/. Token baru yang belum punya file: coba FMP, lalu kembali ke huruf ticker.
const logo = (s, sm) => { const f = noLogo.get(s.t); return `<span class="logo${sm ? " sm" : ""}${f === 2 ? "" : " has"}" aria-hidden="true">${f === 2 ? esc(s.t.slice(0, 4)) : `<img src="${logoSrc(s.t, f)}" alt="" data-logo="${esc(s.t)}" decoding="async">`}</span>`; };
const noLogo = new Map(), logoSrc = (t, f) => f ? `https://financialmodelingprep.com/image-stock/${encodeURIComponent(t)}.png` : `logos/${encodeURIComponent(t)}.webp`;
document.addEventListener("error", e => {
  const i = e.target, t = i.dataset?.logo; if (!t) return;
  if (i.src.includes("/logos/")) { noLogo.set(t, Math.max(1, noLogo.get(t) || 0)); i.src = logoSrc(t, 1); } else { noLogo.set(t, 2); i.parentNode.classList.remove("has"); i.replaceWith(t.slice(0, 4)); }
}, true);
const row = (s, sub, right) => `<button type="button" class="row" data-t="${esc(s.t)}">${logo(s)}<span class="id"><b>${esc(s.t)}</b><small>${sub}</small></span><span class="r">${right}</span></button>`;
const tile = (k, v, s) => `<div class="ms"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
const head = (h, sm = "") => `<div class="sec-h"><h2>${h}</h2><small>${sm}</small></div>`;
const none = m => `<p class="empty">${m}</p>`;
function spark(a) {
  if (!a || a.length < 5) return "";
  const lo = Math.min(...a), hi = Math.max(...a), pts = a.map((v, i) => `${(i / (a.length - 1) * 300).toFixed(1)},${(44 - (v - lo) / (hi - lo || 1) * 40).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 300 48" preserveAspectRatio="none" role="img" aria-label="Harga 60 hari bursa: ${pct(a[a.length - 1] / a[0] - 1)}"><polyline points="${pts}" fill="none" stroke="${a[a.length - 1] >= a[0] ? "var(--buy)" : "var(--sell)"}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const daysTo = t => { const n = x => Date.UTC(...new Date(x).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).split("-").map((v, i) => i === 1 ? v - 1 : +v)); return Math.round((n(t) - n(Date.now())) / 864e5); };
const earnNear = s => s.earn && daysTo(s.earn) >= 0 && daysTo(s.earn) <= 7;

function reasons(s) {
  const r = [];
  if (ok(s.ma200)) r.push(`Harga ${s.price > s.ma200 ? "di atas" : "di bawah"} rata-rata 200 hari (${pct(s.price / s.ma200 - 1)})`);
  if (!s.etf) r.push(ok(s.epsFwd) && s.epsFwd <= 0 ? "Analis memproyeksikan rugi" : ok(s.peFwd) ? `P/E proyeksi ${nf(s.peFwd, 1)}×` : "P/E proyeksi tidak tersedia");
  if (ok(s.revG)) r.push(`Pendapatan ${pct(s.revG, 0)} setahun, margin operasi ${pct(s.opM, 0, false).replace("+", "")}`);
  if (s.ins && (s.ins.buyUsd || s.ins.sellUsd)) r.push(`Insider 90 hari: beli ${big(s.ins.buyUsd)}, jual ${big(s.ins.sellUsd)}`);
  return r;
}
function parts(s) {
  const L = { trend: "Tren", value: "Valuasi", growth: "Bisnis", insider: "Insider" };
  return `<div class="bars">${Object.entries(L).map(([k, n]) => { const v = s.score.parts[k]; return v === null && s.etf ? "" : `<div>${n}<i>${v === null ? "" : `<b style="width:${v}%"></b>`}</i><em>${v === null ? "N/A" : Math.round(v)}</em></div>`; }).join("")}</div>`;
}
function tokBox(s) {
  const k = s.tok;
  return `<div class="tokbox"><div class="t"><b>${esc(k.sym)}</b>${liqChip(k)}<span class="num" data-px="${esc(k.sym)}">${usd(tokPx(k))}</span></div>
    <span class="sub">Selisih ke saham <span data-prem="${esc(k.sym)}">${P(prem(s), 2)}</span> · volume ${big(k.vol7)}/hari</span></div>`;
}
const buyBtn = (k, t = "Buka di Tokocrypto") => `<a class="pri" href="${tokUrl(k)}" target="_blank" rel="noopener">${t} ↗</a>`;
// Penjelasan token: isinya dari pengumuman Tokocrypto, risikonya dari data di dashboard ini.
function explain(s) {
  const k = s.tok, risk = [];
  if (s.lev) risk.push("ETF leverage atau inverse: dirancang untuk pergerakan <b>harian</b>. Nilainya bisa tergerus bila disimpan lama, meski arah tebakan benar.");
  else if (s.etf) risk.push(s.kind === "Pasar luas" ? "Menyebar ke ratusan perusahaan, jadi satu perusahaan jatuh tidak menentukan hasil." : `ETF ${esc(s.kind.toLowerCase())}: berisi banyak saham, tetapi semuanya bergerak karena sebab yang sama.`);
  else risk.push("Satu perusahaan: hasilnya bergantung penuh pada kinerja perusahaan ini.");
  if (ok(s.vola)) risk.push(`Gejolak tahunan ${pct(s.vola, 0, false)}${by.SPY && s.t !== "SPY" && by.SPY.vola ? `, ${nf(s.vola / by.SPY.vola, 1)}× S&amp;P 500` : ""}. Penurunan terdalam setahun: ${pct(s.mdd, 0)}.`);
  if (k.liq === "tipis") risk.push("Perdagangan tokennya tipis. Pakai limit order.");
  return `<div class="expl"><p>${esc(k.about || s.name)}</p><ul class="why"><li>1 ${esc(k.sym)} mengikuti harga 1 saham ${esc(s.t)}.</li>${risk.map(x => `<li>${x}</li>`).join("")}</ul>
    <span class="sub">Diumumkan ${tgl(Date.parse(k.since))} · <a href="${esc(k.url)}" target="_blank" rel="noopener">pengumuman Tokocrypto</a>${k.guide ? ` · <a href="${esc(k.guide)}" target="_blank" rel="noopener">panduan lengkap</a>` : ""}</span></div>`;
}
const HOW = `<details class="how panel"><summary>Cara skor dihitung</summary><ul>
  <li><b>Tren 40%</b>: posisi terhadap rata-rata 50 dan 200 hari, kinerja 6 bulan dibanding SPY, jarak dari puncak 52 minggu.</li>
  <li><b>Valuasi 25%</b>: P/E proyeksi. 12× ke bawah = 100, 60× ke atas atau rugi = 0. Bisa menyesatkan untuk saham siklikal (memori) dan perusahaan penyimpan crypto (MSTR).</li>
  <li><b>Bisnis 20%</b>: pertumbuhan pendapatan dan margin operasi, masing-masing penuh di 30%.</li>
  <li><b>Insider 15%</b>: pembelian bersih minimal $100 rb = 75, dua pembeli atau lebih = 100. Tanpa transaksi = 50, hanya jual = 40, jual di atas 0,1% nilai perusahaan = 20.</li>
  <li>Komponen tanpa data tidak ditebak; bobotnya dibagi ke komponen lain. ETF hanya dinilai dari tren. ETF leverage dan inverse tidak diberi skor.</li>
  <li>KUAT ≥ 65, PANTAU 45–64, LEMAH &lt; 45. Bobotnya penilaian, belum diuji dengan data historis.</li></ul></details>`;

/* ---------- Beranda ---------- */
const DIALC = ["#ea3943", "#f0883d", "#f3ba2f", "#93d14f", "#16c784"];
// Dial setengah lingkaran seperti Whale Terminal. zones: [[sampai, warna]], at dan zona dalam 0-100.
function dial(at, zones, ticks, label) {
  const R = 86, cx = 110, cy = 104, pt = (v, r) => { const a = Math.PI * (1 - v / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)].map(x => x.toFixed(1)); };
  let from = 0; const col = zones.find(z => at <= z[0])[1], [nx, ny] = pt(at, R - 22), [kx, ky] = pt(at, R);
  const arcs = zones.map(([to, c]) => { const p = `<path d="M${pt(from, R).join(" ")} A${R} ${R} 0 0 1 ${pt(to, R).join(" ")}" stroke="${c}" stroke-width="14" fill="none"/>`; from = to; return p; }).join("");
  return `<svg class="gauge" viewBox="0 0 220 124" role="img" aria-label="${label}">${arcs}<circle cx="${kx}" cy="${ky}" r="10" fill="${col}" opacity=".45"/><circle cx="${kx}" cy="${ky}" r="6" fill="#fff"/>
    <line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="#e7eef8" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="6" fill="#e7eef8"/>
    ${ticks.map(([v, t]) => { const e = v === 0 || v === 100, [x, y] = e ? [v ? 196 : 24, 121] : pt(v, R - 17); return `<text x="${x}" y="${y}" fill="#8a9bb8" font-size="10" text-anchor="middle">${t}</text>`; }).join("")}</svg>`;
}
const fngZone = v => v < 25 ? ["Sangat takut", 0] : v < 45 ? ["Takut", 1] : v <= 55 ? ["Netral", 2] : v <= 75 ? ["Serakah", 3] : ["Sangat serakah", 4];
const FNG_TXT = ["Banyak yang menjual karena panik. Dulu sering jadi masa harga murah, tetapi bisa turun lebih dalam.", "Investor cenderung menghindari risiko.", "Tidak condong ke takut maupun serakah.", "Investor berani mengambil risiko. Harga mulai mahal bila berlanjut.", "Terlalu optimis. Koreksi lebih mudah terjadi."];
const VIXZ = [[15, "Tenang", 4, "Pasar tidak mengantisipasi gejolak besar. Kadang juga tanda terlalu santai."], [20, "Normal", 3, "Gejolak pada tingkat wajar."], [30, "Waspada", 1, "Investor membayar lebih mahal untuk perlindungan. Harga mudah naik-turun tajam."], [Infinity, "Panik", 0, "Ketakutan tinggi. Pergerakan harian bisa sangat besar."]];
const vixPos = v => { const p = [[9, 0], [15, 25], [20, 50], [30, 75], [60, 100]]; for (let i = 1; i < p.length; i++) if (v <= p[i][0]) return Math.max(0, p[i - 1][1] + (v - p[i - 1][0]) / (p[i][0] - p[i - 1][0]) * 25); return 100; };
const old = (x, h) => x && Date.now() - x.at > h * 36e5 ? `<span class="down"> · data ${ago(x.at)}</span>` : "";
function fngCard() {
  const f = D.macro.fng; if (!f) return `<section class="panel"><div class="k">Fear &amp; Greed saham US</div>${none("Data belum tersedia")}</section>`;
  const [n, z] = fngZone(f.v), c = (l, v) => `<span>${l} <b style="color:${ok(v) ? DIALC[fngZone(v)[1]] : "inherit"}">${v ?? "–"}</b></span>`;
  return `<section class="panel dcard"><div class="k">Fear &amp; Greed saham US</div>${dial(f.v, [25, 45, 55, 75, 100].map((t, i) => [t, DIALC[i]]), [[0, "Takut"], [100, "Serakah"]], `Fear and Greed ${f.v}, ${n}`)}
    <div class="dval"><b style="color:${DIALC[z]}">${f.v}</b><span>${n}</span></div><p>${FNG_TXT[z]}</p><div class="cmp">${c("Kemarin", f.d1)}${c("1 minggu", f.w1)}${c("1 bulan", f.m1)}</div>
    <span class="foot">0 = sangat takut, 100 = sangat serakah. Sumber: <a href="https://feargreedmeter.com/" target="_blank" rel="noopener">feargreedmeter.com</a>${old(f, 30)}</span></section>`;
}
function vixCard() {
  const x = D.macro.mkt?.idx.vix; if (!x) return `<section class="panel"><div class="k">VIX</div>${none("Data belum tersedia")}</section>`;
  const [, n, z, txt] = VIXZ.find(a => x.v < a[0]), lo = Math.min(...x.h), hi = Math.max(...x.h);
  return `<section class="panel dcard"><div class="k">VIX · pengukur gejolak</div>${dial(vixPos(x.v), [[25, DIALC[4]], [50, DIALC[3]], [75, DIALC[1]], [100, DIALC[0]]], [[0, "Tenang"], [25, "15"], [50, "20"], [75, "30"], [100, "Panik"]], `VIX ${nf(x.v, 1)}, ${n}`)}
    <div class="dval"><b style="color:${DIALC[z]}">${nf(x.v, 1)}</b><span>${n}</span></div><p>${txt}</p>
    <p><b>Apa artinya?</b> VIX dihitung dari harga opsi S&amp;P 500. Angka ${nf(x.v, 1)} berarti pasar memperkirakan indeks bergerak sekitar <b>±${nf(x.v / Math.sqrt(12), 1)}%</b> dalam 30 hari, naik atau turun.</p>
    <div class="cmp"><span>1 hari ${pct(x.chg)}</span><span>1 bulan ${pct(x.chgM, 0)}</span><span>3 bulan: ${nf(lo, 0)}–${nf(hi, 0)}</span></div></section>`;
}
const FED = [["cut", "Turun", "var(--buy)"], ["hold", "Tetap", "#7c8db0"], ["hike", "Naik", "var(--sell)"]];
const fedTop = m => FED.reduce((a, x) => m[x[0]] > m[a[0]] ? x : a);
const fedBar = m => `<div class="fbarx" role="img" aria-label="${FED.map(([k, n]) => `${n} ${pct(m[k], 0, false)}`).join(", ")}">${FED.map(([k, n, c]) => m[k] >= .005 ? `<i style="flex:${m[k]};background:${c}" title="${n} ${pct(m[k], 0, false)}"></i>` : "").join("")}</div>`;
const meets = () => (D.macro.fomc?.meets || []).filter(m => m.t > Date.now());
const left = t => { const n = Math.round((Date.parse(wib(t, { year: "numeric", month: "2-digit", day: "2-digit" }).split("/").reverse().join("-")) - Date.parse(wib(Date.now(), { year: "numeric", month: "2-digit", day: "2-digit" }).split("/").reverse().join("-"))) / 864e5); return n < 0 ? "sudah lewat" : n === 0 ? "hari ini" : n === 1 ? "besok" : `${n} hari lagi`; };
function fomcCard() {
  const f = D.macro.fomc, ms = meets(); if (!ms.length) return `<section class="panel"><div class="k">FOMC berikutnya</div>${none("Data peluang belum tersedia")}</section>`;
  const m = ms[0], [k, n] = fedTop(m), T = { cut: "Bunga lebih rendah biasanya mendukung saham, terutama saham teknologi.", hold: "Bila sesuai perkiraan, reaksi pasar lebih ditentukan oleh nada konferensi pers.", hike: "Bunga lebih tinggi biasanya menekan saham, terutama yang mahal. Karena sudah diperkirakan, kejutannya justru bila bunga ditahan." };
  return `<section class="panel dcard fomc"><div class="k">Suku bunga The Fed · FOMC berikutnya</div><div class="fx"><div>
    <div class="ftop"><div class="fdate"><b>${wib(m.t, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b><span>${jam(m.t)} · ${left(m.t)}</span></div>
    <div class="dval"><b style="color:${k === "hike" ? "var(--sell)" : k === "cut" ? "var(--buy)" : "var(--fg)"}">${pct(m[k], 0, false)}</b><span>peluang ${n.toLowerCase()}</span></div></div>${fedBar(m)}
    <div class="fleg">${FED.map(([k, n, c]) => `<span><i style="background:${c}"></i>${n} <b>${pct(m[k], 0, false)}</b></span>`).join("")}</div></div>
    <div><p>Bunga sekarang ${nf(f.lo)}–${nf(f.hi)}%. ${T[k]}</p>
    ${ms.slice(1).map(x => `<div class="fnext"><span>${wib(x.t, { day: "numeric", month: "short" })}</span>${fedBar(x)}<b>${fedTop(x)[1]} ${pct(x[fedTop(x)[0]], 0, false)}</b></div>`).join("")}</div></div>
    <span class="foot">Peluang dari harga pasar prediksi <a href="https://kalshi.com/markets/kxfeddecision" target="_blank" rel="noopener">Kalshi</a>, berubah terus.${old(f, 30)}</span></section>`;
}
const IDXS = [["spx", "S&P 500", "#3987e5"], ["ndq", "Nasdaq", "#c98500"], ["dow", "Dow Jones", "#9085e9"]];
function summary() {
  const mk = D.macro.mkt, i = mk ? mk.idx : {}, st = D.list.filter(s => !s.etf), m2 = st.filter(s => ok(s.ma200)), above = m2.filter(s => vma(s) > 0).length, upN = st.filter(s => s.chg > 0).length, dn = st.filter(s => s.chg < 0).length;
  const fm = meets()[0], fg = D.macro.fng, br = m2.length ? above / m2.length : null, spx = i.spx || {};
  const g = E.signals({ spx: spx.v, ma50: spx.ma50, ma200: spx.ma200, breadth: br, fng: fg?.v, vix: i.vix?.v, fomc: fm });
  const R = [["trend", "Tren S&P 500", ok(spx.ma200) ? `${pct(spx.v / spx.ma200 - 1)} dari rata-rata 200 hari` : "tidak ada data"], ["breadth", "Saham yang ikut naik", br === null ? "tidak ada data" : `${pct(br, 0, false)} saham di atas MA200`], ["mood", "Sentimen", fg ? `Fear & Greed ${fg.v}, ${fngZone(fg.v)[0].toLowerCase()}` : "tidak ada data"], ["vix", "Gejolak", i.vix ? `VIX ${nf(i.vix.v, 1)}, ${VIXZ.find(a => i.vix.v < a[0])[1].toLowerCase()}` : "tidak ada data"], ["rate", "Suku bunga", fm ? `peluang ${fedTop(fm)[1].toLowerCase()} ${pct(fm[fedTop(fm)[0]], 0, false)}` : "tidak ada data"]];
  const L = { 1: ["Mendukung", "buy", "▲"], 0: ["Netral", "neu", "●"], "-1": ["Menekan", "sell", "▼"] }, mc = { Mendukung: "up", Menekan: "down", Campuran: "flat" }[g.state];
  const sec = mk ? mk.sect.slice().sort((a, b) => b[S.sk ? "chgM" : "chg"] - a[S.sk ? "chgM" : "chg"]) : [], key = S.sk ? "chgM" : "chg", mx = Math.max(...sec.map(x => Math.abs(x[key])), .001);
  return `${head("Ringkasan pasar", ok(spx.at) ? `penutupan ${etDay(spx.at, { weekday: "long", day: "numeric", month: "short" })}` : "")}<div class="grid2 sum">
  <section class="panel"><div class="k">Kondisi pasar untuk membeli saham</div><div class="verd"><b class="${mc}">${g.state}</b><span>${g.good} mendukung · ${g.n - g.good - g.bad} netral · ${g.bad} menekan</span></div>
    <div class="sigs">${R.map(([k, n, t]) => { const l = L[g.v[k]] || ["Tidak ada data", "dim", "–"]; return `<div class="sig"><span class="chip ${l[1]}">${l[2]} ${l[0]}</span><b>${esc(n)}</b><span>${esc(t)}</span></div>`; }).join("")}</div>
    <span class="foot">Aturan sederhana, bukan ramalan. Selisih 2 sinyal atau lebih menentukan hasilnya.</span></section>
  <section class="panel"><div class="k">Indeks utama, 3 bulan</div>${mk ? `<div class="lc" id="lc" tabindex="0" role="img" aria-label="${IDXS.filter(x => i[x[0]]).map(([k, n]) => `${n} ${pct(i[k].v / i[k].h[0] - 1)}`).join(", ")} dalam 3 bulan"></div>
    <div class="ixs">${IDXS.filter(x => i[x[0]]).map(([k, n, c]) => `<div><span><i style="background:${c}"></i>${esc(n)}</span><b>${nf(i[k].v, 0)}</b>${P(i[k].chg)}</div>`).join("")}${i.us10y ? `<div><span>Obligasi 10 th</span><b>${nf(i.us10y.v)}%</b><span class="mut">imbal hasil</span></div>` : ""}</div>` : none("Data belum tersedia")}</section>
  <section class="panel"><div class="k khead">Sektor S&amp;P 500<span class="mini">${fc("sk", "", "1 hari")}${fc("sk", "1", "1 bulan")}</span></div><div class="secb">${sec.map(x => `<div><span>${esc(x.n)}</span><i><u class="${x[key] >= 0 ? "p" : "n"}" style="width:${(Math.abs(x[key]) / mx * 50).toFixed(1)}%"></u></i><b>${P(x[key])}</b></div>`).join("") || none("Data belum tersedia")}</div></section>
  <section class="panel"><div class="k">Seberapa luas kenaikannya</div>${[["Naik vs turun, sesi terakhir", upN, dn, "naik", "turun"], ["Posisi terhadap MA200", above, m2.length - above, "di atas", "di bawah"]].map(([t, a, b, x, y]) => `<div class="brd"><span>${t}</span><div class="fbarx"><i style="flex:${a};background:var(--buy)"></i><i style="flex:${b};background:var(--sell)"></i></div><div class="brl"><b>${a} ${x}</b><b>${b} ${y}</b></div></div>`).join("")}
    <p class="ptxt">${br === null ? "" : br >= .6 ? "Kenaikan ditopang banyak saham. Ini lebih sehat daripada naik karena segelintir nama besar." : br >= .4 ? "Terbagi hampir rata. Pemilihan saham lebih menentukan daripada arah pasar." : "Sebagian besar saham sedang dalam tren turun, meski indeks bisa tetap tinggi karena saham raksasa."}</p><span class="foot">Dari ${st.length} saham di Tokocrypto, bukan seluruh bursa.</span></section></div>`;
}
// Tanda pada daftar MA200, sama dengan Whale Terminal. Hanya tampil selama harga masih di sisi yang cocok.
const SIG = {
  hold: ["Di atas >60 hari", "#16c784", `<path d="M1.5 12 6 7.5l3 2.5 5-6M10.5 4H14v3.5"/>`],
  golden: ["Golden cross", "#f3ba2f", `<path d="M1.5 12.5C6 12 9 8 14.5 2.5"/><path d="M1.5 6.5c5 0 8 1.5 13 3.5" opacity=".55"/><circle cx="8" cy="8.2" r="2.1" fill="#f3ba2f" stroke="none"/>`],
  brk: ["Tembus + volume", "#22d3ee", `<path d="M1.5 9h13" stroke-dasharray="2 2" opacity=".7"/><path d="M8 7V1.5M5.5 4 8 1.5 10.5 4M3.5 14.5v-2M8 14.5V11M12.5 14.5v-3"/>`] };
const SIG_TXT = { hold: "Lebih dari 60 hari berturut-turut tutup di atas MA200. Tren naik sudah mapan.", golden: "MA50 baru memotong naik MA200, maksimal 14 hari lalu. Tren mulai berbalik naik.", brk: "Tutup di atas MA200 maks. 7 hari lalu, volume ≥ 1,5× rata-rata 20 hari." };
const sigIcon = k => `<svg class="sg" viewBox="0 0 16 16" role="img" aria-label="${SIG[k][0]}" fill="none" stroke="${SIG[k][1]}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><title>${SIG[k][0]}</title>${SIG[k][2]}</svg>`;
const sigOf = s => s.sig ? [vma(s) > 0 && s.sig.hold && "hold", s.sig.golden && "golden", vma(s) > 0 && s.sig.brk && "brk"].filter(Boolean) : [];
const maDays = s => !s.mad ? "–" : s.mad.up !== (vma(s) > 0) ? "hari ini" : s.mad.days + (s.mad.capped ? "+" : "") + " hari";
function home() {
  const m = E.market(Date.now()), top = D.list.filter(s => s.score && !s.etf && s.score.filled >= 85).sort((a, b) => b.score.total - a.score.total).slice(0, 6);
  const buys = D.list.filter(s => s.ins && s.ins.buyUsd >= 1e5 && s.ins.buyUsd > s.ins.sellUsd).sort((a, b) => (b.ins.buyUsd - b.ins.sellUsd) - (a.ins.buyUsd - a.ins.sellUsd)).slice(0, 6);
  const vd = Math.max(...D.list.map(s => s.volDay || 0)), half = D.list.some(s => s.volDay === vd && s.volHalf);
  const noMa = D.list.filter(s => !ok(vma(s)) && (!S.macore || s.core)).length, pool = D.list.filter(s => ok(vma(s)) && (!S.macore || s.core)), up = pool.filter(s => vma(s) > 0).sort((a, b) => vma(b) - vma(a)), dn = pool.filter(s => vma(s) <= 0).sort((a, b) => vma(b) - vma(a)), list = S.ma ? up : dn, mx = Math.max(...list.map(s => Math.abs(vma(s))), .01), n = S.more.ma || list.length <= 24 ? list.length : 20;
  return `<div class="dials">${fngCard()}${vixCard()}${fomcCard()}</div>
  <div class="mstat"><b>${PHASE[m.phase]}</b><span>${m.phase === "buka" ? "Tutup" : "Buka"} ${tglJam(m.next)}</span></div>
  ${summary()}
  <section class="panel"><div class="hh"><h2>Heatmap</h2><div class="mini">${fc("hm", "", "Semua")}${fc("hm", "saham", "Saham")}${fc("hm", "etf", "ETF")}${fc("hm", "inti", "Watchlist")}</div></div>
    <p class="ptxt">Besar kotak = nilai perdagangan saham dalam 1 hari. Warna = perubahan harga. Ketuk untuk detail.</p><div class="tmap" id="heat"></div>
    <span class="foot">Vol = sesi ${vd ? new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" }).format(vd) : "terakhir"}, ▲▼ dibanding sesi sebelumnya.${half ? " Sesi itu hanya setengah hari, jadi wajar volumenya turun." : ""} MA200 = jarak harga dari rata-rata 200 hari.</span></section>
  <section class="panel"><div class="hh"><h2>Di atas MA200 harian <small>${up.length} dari ${pool.length} ${S.macore ? "watchlist" : "saham & ETF"} (${pct(pool.length ? up.length / pool.length : 0, 0, false)})</small></h2><div class="mini">${fc("macore", true, "Watchlist")}${fc("macore", false, "Semua")}</div></div>
    <div class="seg" role="group" aria-label="Posisi terhadap MA200"><button type="button" data-set="ma:true" aria-pressed="${S.ma}">Di atas (${up.length})</button><button type="button" data-set="ma:false" aria-pressed="${!S.ma}">Di bawah (${dn.length})</button></div>
    <div class="mal mas"><div class="mal-h"><span class="sgs">${Object.keys(SIG).map(k => `<span>${sigIcon(k)} ${SIG[k][0]} <b>${pool.filter(s => sigOf(s).includes(k)).length}</b></span>`).join("")}</span><span>jarak dari MA200 · lama di ${S.ma ? "atas" : "bawah"}nya</span></div>
    ${list.slice(0, n).map(s => `<button type="button" data-t="${esc(s.t)}">${logo(s, 1)}<b>${esc(s.t)}</b><i><u style="width:${(Math.abs(vma(s)) / mx * 100).toFixed(1)}%;background:var(--${vma(s) > 0 ? "buy" : "sell"})"></u></i><span class="num ${cls(vma(s))}">${pct(vma(s), Math.abs(vma(s)) < .01 ? 1 : 0)}</span><span class="num d">${maDays(s)}</span><em>${sigOf(s).map(k => sigIcon(k)).join("")}</em></button>`).join("") || none("Tidak ada")}</div>
    ${list.length > n ? `<button type="button" class="more" data-more="ma" style="display:block;margin:0 auto 10px">Tampilkan ${list.length - n} lagi</button>` : ""}
    <div class="sgx">${Object.keys(SIG).map(k => `<div>${sigIcon(k)}<p><b style="color:${SIG[k][1]}">${SIG[k][0]}</b>${SIG_TXT[k]}</p></div>`).join("")}</div>
    <span class="foot">Ikon = kandidat untuk dicek, bukan sinyal beli. Hari = hari bursa, jadi 60 hari sekitar 3 bulan. Tanda + = bisa lebih lama. Ketuk nama untuk grafik.${noMa ? ` ${noMa} belum punya riwayat 200 hari.` : ""}</span></section>
  <div class="grid2">
    <section class="panel"><div class="k">Skor tertinggi</div>${top.map(s => row(s, esc(s.name), scr(s))).join("") || none("Belum ada skor")}</section>
    <section class="panel"><div class="k">Insider beli bersih, 90 hari</div>${buys.map(s => row(s, `${s.ins.buyers} pembeli · jual ${big(s.ins.sellUsd)}`, `<span class="up">+${big(s.ins.buyUsd - s.ins.sellUsd)}</span>`)).join("") || none("Tidak ada pembelian bersih di atas $100 rb")}</section>
  </div>${HOW}`;
}
function drawHeat() {
  const box = $("heat"), W = box ? box.clientWidth : 0; if (!W) return;
  const H = W < 560 ? 620 : W < 900 ? 640 : 580, vs = x => pct(x, 0).replace(/[+−]/, "");
  const items = D.list.filter(s => s.volD > 0 && (!S.hm || (S.hm === "inti" ? s.core : S.hm === "etf" ? s.etf : !s.etf))).sort((a, b) => b.volD - a.volD).slice(0, W < 560 ? 20 : 42).map(s => ({ s, value: s.volD }));
  box.style.height = H + "px";
  box.innerHTML = E.treemap(items, W, H).map(b => {
    const s = b.s, ma = vma(s), w = b.w - 3, h = b.h - 3, a = Math.min(.85, Math.max(.2, Math.abs(s.chg || 0) / .05)), vc = s.volChg;
    const lv = w >= 165 && h >= 136 ? 4 : w >= 92 && h >= (w < 124 ? 118 : 104) ? 3 : w >= 56 && h >= 50 ? 2 : w >= 30 && h >= 20 ? 1 : 0;
    const lab = `${s.t} harga ${usd(s.price)}, ${pct(s.chg)}, volume ${big(s.volD)}${ok(vc) ? ` (${pct(vc, 0)})` : ""}${ok(ma) ? `, ${pct(ma, 0)} dari MA200` : ""}`;
    return `<button type="button" class="tm tm${lv}" data-t="${esc(s.t)}" title="${esc(lab)}" aria-label="${esc(lab)}" style="left:${b.x.toFixed(1)}px;top:${b.y.toFixed(1)}px;width:${Math.max(1, w).toFixed(1)}px;height:${Math.max(1, h).toFixed(1)}px;background:linear-gradient(160deg, rgba(${s.chg >= 0 ? "22,199,132" : "234,57,67"},${a.toFixed(2)}), rgba(12,21,38,.55))">
      ${lv ? `<span class="t">${lv >= 3 ? logo(s, 1) : ""}${esc(s.t)}</span>` : ""}${lv >= 3 ? `<span class="p">${usd(s.price)}</span>` : ""}${lv >= 2 ? `<span class="c">${pct(s.chg, lv >= 3 ? 2 : 1)}</span>` : ""}
      ${lv >= 3 ? `<span class="v"><small>Vol</small> ${big(s.volD)}${ok(vc) ? `${w < 135 ? "<br>" : " "}<b>${vc >= 0 ? "▲" : "▼"}${vs(vc)}</b>` : ""}</span>` : lv === 2 && h >= 66 && w >= 88 ? `<span class="v"><small>Vol</small> ${big(s.volD)}</span>` : ""}${lv >= 3 && ok(ma) ? `<span class="v"><small>MA200</small> <b>${pct(ma, 0)}</b></span>` : ""}</button>`;
  }).join("");
}
function drawLines() {
  const box = $("lc"); if (!box) return;
  const L = IDXS.filter(x => D.macro.mkt.idx[x[0]]).map(([k, n, c]) => { const h = D.macro.mkt.idx[k].h; return { n, c, v: h.map(x => x / h[0] - 1) }; }), N = Math.min(...L.map(l => l.v.length));
  const W = box.clientWidth, H = box.clientHeight, all = L.flatMap(l => l.v), lo = Math.min(0, ...all), hi = Math.max(0, ...all), X = i => i / (N - 1) * (W - 46), Y = v => 8 + (hi - v) / (hi - lo || 1) * (H - 16), step = [.01, .02, .05, .1, .2].find(s => (hi - lo) / s <= 5) || .5;
  const grid = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) grid.push(Math.abs(v) < 1e-9 ? 0 : v);
  box.innerHTML = `<svg width="${W}" height="${H}">${grid.map(v => `<line x1="0" x2="${W - 46}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? "#1b2945" : "#56688a"}"/><text x="${W - 40}" y="${Y(v) + 4}" fill="#8a9bb8" font-size="11">${pct(v, 0)}</text>`).join("")}${L.map(l => `<polyline points="${l.v.slice(0, N).map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="${l.c}" stroke-width="2" stroke-linejoin="round"/>`).join("")}<line id="lcx" y1="0" y2="${H}" stroke="#8a9bb8" stroke-dasharray="3 3" visibility="hidden"/></svg><div class="tip" id="lct" hidden></div>`;
  const show = i => { const t = $("lct"), x = X(i), b = N - 1 - i; $("lcx").setAttribute("x1", x); $("lcx").setAttribute("x2", x); $("lcx").setAttribute("visibility", "visible"); t.hidden = false; t.innerHTML = `<span>${b ? `${b} hari bursa lalu` : "penutupan terakhir"}</span>${L.map(l => `<div><i style="background:${l.c}"></i>${esc(l.n)} <b>${pct(l.v[i])}</b></div>`).join("")}`; t.style.left = (x > W / 2 ? x - t.offsetWidth - 10 : x + 10) + "px"; };
  const hide = () => { $("lct").hidden = true; $("lcx").setAttribute("visibility", "hidden"); }; let at = N - 1;
  box.onpointermove = box.onpointerdown = e => show(at = Math.max(0, Math.min(N - 1, Math.round((e.clientX - box.getBoundingClientRect().left) / (W - 46) * (N - 1)))));
  box.onpointerleave = box.onblur = hide;
  box.onkeydown = e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); show(at = Math.max(0, Math.min(N - 1, at + (e.key === "ArrowLeft" ? -1 : 1)))); } };
}

/* ---------- Fokus ---------- */
const KIND = { "Pasar luas": ["buy", 0], "Satu sektor": ["neu", 1], "Satu negara": ["neu", 2], "Tematik": ["neu", 3] };
function fokus() {
  const etf = D.list.filter(s => s.etf && !s.lev).sort((a, b) => KIND[a.kind][1] - KIND[b.kind][1] || a.vola - b.vola), st = D.list.filter(s => s.core && !s.etf).sort((a, b) => (rank(b) ?? -9999) - (rank(a) ?? -9999));
  const isE = S.fk === "etf", l = isE ? etf : st, base = by.SPY && by.SPY.vola, mx = Math.max(...l.map(s => s.vola || 0));
  return `<div class="seg" role="group" aria-label="Jenis"><button type="button" data-set="fk:etf" aria-pressed="${isE}">ETF<span class="n">${etf.length}</span></button><button type="button" data-set="fk:saham" aria-pressed="${!isE}">Saham Individu<span class="n">${st.length}</span></button></div>
    <div class="note">${isE ? `<b>Mulai dari ETF pasar luas.</b> Satu ETF berisi banyak saham sehingga risikonya tersebar. ETF satu sektor atau satu negara tetap bisa sangat bergejolak; lihat angka gejolaknya. ETF leverage sengaja tidak masuk Fokus.` : `<b>Risiko lebih terpusat.</b> Hasil bergantung pada satu perusahaan. Bandingkan gejolaknya dengan S&amp;P 500 sebelum menentukan jumlah.`}</div>
    <section class="panel"><div class="k">Gejolak tahunan, makin pendek makin tenang</div><div class="mal">${l.slice().filter(s => ok(s.vola)).sort((a, b) => a.vola - b.vola).map(s => `<button type="button" data-t="${esc(s.t)}">${logo(s, 1)}<b>${esc(s.t)}</b><i><u style="width:${(s.vola / mx * 100).toFixed(1)}%;background:var(--accent)"></u></i><span class="num">${pct(s.vola, 0, false)}</span></button>`).join("")}</div><span class="foot">Dihitung dari 60 hari bursa terakhir, dijadikan ukuran setahun.${base && !isE ? ` Pembanding: S&amp;P 500 (SPY) ${pct(base, 0, false)}.` : ""}</span></section>
    <div class="cards">${l.map(s => `<article class="card"><div class="card-h">${logo(s)}<div class="id"><b>${esc(s.t)}</b><span class="sub">${esc(s.name)}</span></div><div class="p"><b>${usd(s.price)}</b>${P(s.chg)}</div></div>${spark(s.spark)}
    <div class="chips">${s.etf ? `<span class="chip ${KIND[s.kind][0]}">${esc(s.kind)}</span>` : ""}${s.score ? `<span class="chip ${{ KUAT: "buy", PANTAU: "neu", LEMAH: "sell" }[s.score.label]}">${s.etf ? "Tren " : ""}${s.score.label} ${s.score.total}</span>` : ""}${earnNear(s) ? `<span class="chip neu">Earnings ${daysTo(s.earn)} hari lagi</span>` : ""}</div>
    <div class="stats">${tile("Gejolak tahunan", pct(s.vola, 0, false), base && ok(s.vola) && s.t !== "SPY" ? `${nf(s.vola / base, 1)}× S&amp;P 500` : "patokan pembanding")}${tile("Turun terdalam", pct(s.mdd, 0), "dari puncak, 1 tahun")}</div>
    ${s.score && !s.etf ? parts(s) : ""}<ul class="why">${reasons(s).map(x => `<li>${x}</li>`).join("")}</ul>${tokBox(s)}
    <div class="acts"><button type="button" data-t="${esc(s.t)}">Lihat detail</button>${buyBtn(s.tok)}</div></article>`).join("")}</div>${HOW}`;
}

/* ---------- tabel bersama ---------- */
function table(cols, list, sort, key) {
  const c = cols.find(x => x.id === sort[0]) || cols[0], v = s => c.v(s);
  const l = list.slice().sort((a, b) => { const x = v(a), y = v(b), nx = x === null || x === undefined, ny = y === null || y === undefined; return nx || ny ? nx - ny : (typeof x === "string" ? x.localeCompare(y) : x - y) * sort[1]; });
  const n = S.more[key] ? l.length : 40;
  return `<div class="panel twrap"><table class="tbl"><thead><tr>${cols.map(x => `<th class="${x.l ? "l" : ""}"${x.id === c.id ? ` aria-sort="${sort[1] > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-sort="${key}:${x.id}">${x.h}${x.id === c.id ? (sort[1] > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead>
    <tbody>${l.slice(0, n).map(s => `<tr data-t="${esc(s.t)}">${cols.map(x => `<td class="${x.l ? "l" : ""}">${x.f(s)}</td>`).join("")}</tr>`).join("")}</tbody></table>${l.length ? "" : none("Tidak ada yang cocok dengan filter ini")}</div>
    ${l.length > n ? `<button type="button" class="more" data-more="${key}">Tampilkan ${l.length - n} lagi</button>` : ""}`;
}
const nameCell = s => `<span class="nmc">${logo(s, 1)}<span><button type="button" class="tkr">${esc(s.t)}</button><span class="sub">${esc(s.name)}</span></span></span>`;
const fc = (k, v, t) => `<button type="button" class="fc" data-set="${k}:${v}" aria-pressed="${String(S[k]) === String(v)}">${t}</button>`;
const match = (s, q) => !q || (s.t + " " + s.name + " " + s.tok.sym).toLowerCase().includes(q.toLowerCase());

function saham() {
  const secs = [...new Set(D.list.map(s => s.sector))].filter(Boolean).sort();
  const l = D.list.filter(s => match(s, S.q) && (!S.sec || s.sector === S.sec) && (!S.only || (S.only === "core" ? s.core : s.score?.label === S.only)) && (!S.src || (S.src === "lev" ? s.lev : S.src === "etf" ? s.etf && !s.lev : !s.etf)));
  const cols = [
    { id: "t", h: "Saham", v: s => s.t, f: nameCell }, { id: "score", h: "Skor", v: rank, f: scr },
    { id: "price", h: "Harga", v: s => s.price, f: s => usd(s.price) }, { id: "chg", h: "1 hari", v: s => s.chg, f: s => P(s.chg) }, { id: "r21", h: "1 bulan", v: s => s.r21, f: s => P(s.r21, 0) }, { id: "r126", h: "6 bulan", v: s => s.r126, f: s => P(s.r126, 0) },
    { id: "ma", h: "vs MA200", v: vma, f: s => P(vma(s), 0) },
    { id: "pe", h: "P/E proyeksi", v: s => s.peFwd > 0 ? s.peFwd : null, f: s => s.peFwd > 0 ? nf(s.peFwd, 1) + "×" : s.epsFwd <= 0 && ok(s.epsFwd) ? "rugi" : "–" }, { id: "mcap", h: "Nilai", v: s => s.mcap, f: s => big(s.mcap) },
    { id: "tok", h: "Token", l: 1, v: s => s.tok.sym, f: s => `<span class="chip neu">${esc(s.tok.sym)}</span>` }];
  return head("Saham & ETF", `${l.length} dari ${D.list.length} yang tersedia di Tokocrypto · ketuk baris untuk detail`) + `<div class="fbar"><input type="search" id="q" placeholder="Cari NVDA, Apple…" aria-label="Cari saham" value="${esc(S.q)}"><select id="sec" aria-label="Sektor"><option value="">Semua sektor</option>${secs.map(x => `<option${x === S.sec ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>
    ${fc("only", "", "Semua")}${fc("only", "core", "Inti")}${fc("only", "KUAT", "Kuat")}${fc("only", "PANTAU", "Pantau")}${fc("only", "LEMAH", "Lemah")}</div>
    <div class="fbar">${fc("src", "", "Semua jenis")}${fc("src", "saham", "Saham")}${fc("src", "etf", "ETF")}${fc("src", "lev", "ETF leverage")}</div>${table(cols, l, S.sort, "sort")}${HOW}`;
}

/* ---------- Token ---------- */
const TSORT = { vol: ["Volume terbesar", s => -(s.tok.vol7 || 0)], prem: ["Token termurah dibanding saham", s => prem(s) ?? 9], chg: ["Naik terbanyak 24 jam", s => -(tokChg(s.tok) ?? -9)], since: ["Terbaru di Tokocrypto", s => -Date.parse(s.tok.since)], t: ["Nama A–Z", null] };
function token() {
  const F = { "": () => 1, inti: s => s.core, etf: s => s.etf && !s.lev, lev: s => s.lev, likuid: s => s.tok.liq === "likuid", tipis: s => s.tok.liq === "tipis" }, key = TSORT[S.tsort][1];
  const l = D.list.filter(s => match(s, S.tq) && F[S.tf](s)).sort((a, b) => key ? key(a) - key(b) || a.t.localeCompare(b.t) : a.t.localeCompare(b.t)), n = S.more.tok ? l.length : 24;
  return head("Token saham di Tokocrypto", `${l.length} dari ${D.list.length} token · daftar dicek ${tgl(D.tokoAt)}`) + `
    <div class="fbar"><input type="search" id="tq" placeholder="Cari NVDAB…" aria-label="Cari token" value="${esc(S.tq)}"><select id="tsort" aria-label="Urutkan">${Object.entries(TSORT).map(([k, v]) => `<option value="${k}"${k === S.tsort ? " selected" : ""}>${v[0]}</option>`).join("")}</select></div>
    <div class="fbar">${fc("tf", "", "Semua")}${fc("tf", "inti", "Watchlist")}${fc("tf", "etf", "ETF")}${fc("tf", "lev", "ETF leverage")}${fc("tf", "likuid", "Likuid")}${fc("tf", "tipis", "Tipis")}</div>
    <div class="cards">${l.slice(0, n).map(s => { const k = s.tok, o = !!S.more["x" + k.sym]; return `<article class="card"><div class="card-h">${logo(s)}<div class="id"><b>${esc(k.sym)}</b><span class="sub">${esc(s.name)}</span></div><div class="p"><b data-px="${esc(k.sym)}">${usd(tokPx(k))}</b><span data-chg="${esc(k.sym)}">${P(tokChg(k))}</span></div></div>
      <div class="tkv"><span>Saham <b>${usd(s.ref)}</b></span><span>Selisih <b data-prem="${esc(k.sym)}">${P(prem(s), 2)}</b></span><span>Volume <b>${big(k.vol7)}</b></span><span>Spread <b>${pct(k.spread, 2, false)}</b></span></div>
      <div class="chips">${liqChip(k)}${s.lev ? `<span class="chip sell">Leverage/inverse</span>` : s.etf ? `<span class="chip buy">ETF</span>` : ""}</div>${o ? explain(s) : ""}
      <div class="acts"><button type="button" data-x="${esc(k.sym)}" aria-expanded="${o}">${o ? "Tutup penjelasan" : "Penjelasan"}</button><button type="button" data-t="${esc(s.t)}">Grafik</button>${buyBtn(k, "Tokocrypto")}</div></article>`; }).join("")}</div>${l.length ? "" : none("Tidak ada yang cocok dengan filter ini")}
    ${l.length > n ? `<button type="button" class="more" data-more="tok">Tampilkan ${l.length - n} lagi</button>` : ""}
    <details class="how panel"><summary>Apa itu token saham (bStocks)?</summary><ul><li>Token di BNB Smart Chain yang mengikuti harga 1 saham. Diterbitkan BTECH Holdings, afiliasi Binance, dengan jaminan saham 1:1. Tokocrypto menjualnya dalam USDT.</li><li>Anda memegang token, bukan saham: tidak ada hak suara, dan ada risiko penerbit.</li><li>Dividen tidak dibayar tunai. Nilai bersih setelah pajak dan biaya menjadi tambahan token.</li><li>Token diperdagangkan 24/7. Saat bursa US tutup, selisih ke harga saham bisa melebar.</li></ul></details>
    <details class="how panel"><summary>Cara membaca angkanya</summary><ul><li><b>Harga, volume, spread</b> diambil dari Binance Spot. Harga di Tokocrypto bisa sedikit berbeda, jadi cek lagi sebelum membeli.</li><li><b>Selisih</b>: harga token dibanding perdagangan saham terakhir, termasuk pre-market dan after-hours. Minus berarti token lebih murah.</li><li><b>Volume</b>: rata-rata per hari, 7 hari terakhir.</li><li><b>Likuid</b>: ≥ $500 rb/hari dan spread ≤ 0,15%. <b>Cukup</b>: ≥ $50 rb dan ≤ 0,5%. Selain itu <b>Tipis</b>.</li></ul></details>`;
}

/* ---------- Insider ---------- */
function insider() {
  const l = Object.entries(INS.tx).flatMap(([t, a]) => by[t] ? a.map(x => ({ ...x, s: by[t] })) : []).filter(x => x.usd > 0 && (!S.ik || x.k === S.ik) && (!S.icore || x.s.core)).sort((a, b) => b.t - a.t || b.usd - a.usd);
  const agg = D.list.filter(s => s.ins), sum = k => agg.reduce((a, s) => a + s.ins[k], 0), n = S.more.ins ? l.length : 50;
  return head("Transaksi insider", "direksi, komisaris, dan pemegang besar · pasar terbuka saja") + `
    <div class="stats four">${tile("Dibeli, 90 hari", big(sum("buyUsd")), `${agg.filter(s => s.ins.buyUsd).length} perusahaan`)}${tile("Dijual, 90 hari", big(sum("sellUsd")), `${agg.filter(s => s.ins.sellUsd).length} perusahaan`)}${tile("Beli bersih", agg.filter(s => s.ins.buyUsd > s.ins.sellUsd).length, "perusahaan")}${tile("Data diambil", INS.at ? tgl(INS.at) : "–", "diperbarui harian")}</div>
    <div class="fbar">${fc("ik", "buy", "Beli")}${fc("ik", "sell", "Jual")}${fc("ik", "", "Semua")}${fc("icore", !S.icore, S.icore ? "✓ Hanya inti" : "Hanya inti")}</div>
    <div class="panel twrap"><table class="tbl"><thead><tr><th><span>Saham</span></th><th class="l"><span>Aksi</span></th><th><span>Nilai</span></th><th><span>Harga rata-rata</span></th><th><span>Tanggal</span></th><th class="l"><span>Siapa</span></th></tr></thead><tbody>
    ${l.slice(0, n).map(x => `<tr data-t="${x.s.t}"><td>${nameCell(x.s)}</td><td class="l"><span class="chip ${x.k === "buy" ? "buy" : "sell"}">${x.k === "buy" ? "BELI" : "JUAL"}</span></td><td>${big(x.usd)}</td><td>${x.sh ? usd(x.usd / x.sh) : "–"}</td><td>${etDay(x.t + 432e5, { day: "numeric", month: "short", year: "2-digit" })}</td><td class="l">${esc(x.who)}<span class="sub">${esc(x.role)}</span></td></tr>`).join("")}</tbody></table>${l.length ? "" : none("Tidak ada transaksi untuk filter ini")}</div>
    ${l.length > n ? `<button type="button" class="more" data-more="ins">Tampilkan ${l.length - n} lagi</button>` : ""}
    <details class="how panel"><summary>Cara membaca</summary><ul><li>Pembelian lebih informatif daripada penjualan. Penjualan sering terjadwal, untuk pajak, atau diversifikasi.</li><li>Hibah saham, pelaksanaan opsi, dan hadiah tidak ditampilkan.</li><li>Sumber: ringkasan SEC Form 4 dari Yahoo Finance, 6 bulan terakhir. Penjualan terjadwal (10b5-1) tidak dibedakan. Tautan dokumen SEC ada di detail saham.</li></ul></details>`;
}

/* ---------- Event ---------- */
const EVK = {
  fomc: ["Suku bunga The Fed (FOMC)", "Bunga turun atau nada longgar mendukung saham. Bunga naik atau nada ketat menekan, terutama saham teknologi."],
  cpi: ["Inflasi AS (CPI)", "Di bawah perkiraan: peluang bunga turun, saham terdorong. Di atas perkiraan: sebaliknya."],
  pce: ["Inflasi AS (PCE)", "Ukuran inflasi yang dipakai The Fed. Lebih rendah dari perkiraan biasanya baik untuk saham."],
  nfp: ["Data tenaga kerja AS (NFP)", "Terlalu kuat: bunga bertahan tinggi. Terlalu lemah: khawatir resesi."] };
function event() {
  const e = D.list.filter(s => s.earn && daysTo(s.earn) >= 0 && daysTo(s.earn) <= 100).sort((a, b) => a.earn - b.earn || b.mcap - a.mcap), core = e.filter(s => s.core), mac = CAL.events.map(x => ({ ...x, at: Date.parse(`${x.day}T${x.time}:00+07:00`) })).filter(x => x.at > Date.now() - 36e5 && x.at < Date.now() + 100 * 864e5);
  const miss = D.list.filter(s => s.core && !s.etf && !e.includes(s)).map(s => s.t), isM = S.ev === "makro", l = S.ev === "inti" ? core : e, g = new Map();
  for (const s of l) { const d = etDay(s.earn, { weekday: "long", day: "numeric", month: "long" }); g.set(d, [...(g.get(d) || []), s]); }
  const dl = t => { const n = daysTo(t); return n ? `${n} hari lagi` : "hari ini"; };
  const next = [core[0] && [`Earnings ${core[0].t}`, etDay(core[0].earn, { day: "numeric", month: "short" }), dl(core[0].earn), core[0].earn], ...["fomc", "cpi", "nfp"].map(k => { const x = mac.find(y => y.kind === k); return x && [k.toUpperCase(), wib(x.at, { day: "numeric", month: "short" }), left(x.at), x.at]; })].filter(Boolean).sort((a, b) => a[3] - b[3]);
  return head("Event", "100 hari ke depan") + `<div class="stats four">${next.map(x => tile(x[0], x[1], x[2])).join("")}</div>
    <div class="seg" role="group" aria-label="Jenis event"><button type="button" data-set="ev:inti" aria-pressed="${S.ev === "inti"}">Earnings watchlist<span class="n">${core.length}</span></button><button type="button" data-set="ev:semua" aria-pressed="${S.ev === "semua"}">Semua earnings<span class="n">${e.length}</span></button><button type="button" data-set="ev:makro" aria-pressed="${isM}">Makro<span class="n">${mac.length}</span></button></div>
    ${isM ? `<div class="cards">${mac.map(x => { const m = x.kind === "fomc" && meets().find(y => Math.abs(y.t - x.at) < 6e4); return `<section class="card"><div class="k">${wib(x.at, { weekday: "long", day: "numeric", month: "long" })} · ${jam(x.at)}</div><div class="hh"><b>${EVK[x.kind][0]}${x.ref ? ` · ${esc(x.ref)}` : ""}</b><span class="chip dim">${left(x.at)}</span></div>${m ? `${fedBar(m)}<div class="fleg">${FED.map(([k, n, c]) => `<span><i style="background:${c}"></i>${n} <b>${pct(m[k], 0, false)}</b></span>`).join("")}</div>` : ""}<span class="mut">${EVK[x.kind][1]}</span></section>`; }).join("") || none("Belum ada jadwal")}</div><p class="foot">Jadwal resmi dicek ${tgl(Date.parse(CAL.asOf))}.</p>`
    : `<div class="cards">${[...g].map(([d, a]) => `<section class="panel${a.some(s => s.core) && S.ev !== "inti" ? " glow" : ""}"><div class="k">${d} · ${dl(a[0].earn)}</div>${a.map(s => row(s, `${s.core && S.ev !== "inti" ? "★ " : ""}${esc(s.name)}`, `${ok(s.epsEst) ? "EPS " + nf(s.epsEst, 2) : "–"}<small class="sub">${s.earnEst ? "tanggal perkiraan" : "terjadwal"}</small>`)).join("")}</section>`).join("") || none("Belum ada jadwal")}</div>
    <p class="foot">${S.ev === "inti" && miss.length ? `Belum ada tanggal: ${miss.join(", ")}. ` : ""}Tanggal waktu New York. EPS = rata-rata proyeksi analis. Tanggal perkiraan bisa bergeser; cek situs perusahaan menjelang hari H. Harga sering melonjak atau jatuh setelah laporan.</p>`}`;
}

/* ---------- valuasi ala Warren Buffett ---------- */
let bfP = null;
const bfLoad = () => bfP || (bfP = Promise.all(["data/bf.json", "config/buffett.json"].map(async f => { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw new Error(f); return r.json(); })).catch(e => { bfP = null; throw e; }));
const BFI = { 1: ["ok", "✓", "Lolos"], 0.5: ["mid", "~", "Sebagian"], 0: ["no", "✕", "Gagal"], null: ["na", "?", "Cek sendiri / data tidak ada"] };
async function drawBf(s) {
  let html;
  try {
    const [b, c] = await bfLoad(), f = b.T[s.t], v = f && E.buffett(s, { ...f, fx: b.fx[f.cur] }, D.macro.mkt?.idx.us10y?.v, c.nilai[s.t]);
    html = v ? bfHtml(s, v, f, c) : none("Laporan keuangan perusahaan ini belum tersedia, jadi nilainya tidak dihitung.");
  } catch (e) { console.error(e); html = none("Laporan keuangan gagal dimuat. Tutup lalu buka lagi detail ini."); }
  const el = $("bf"); if (el && S.sheet === s.t) el.innerHTML = `<h2>Valuasi ala Warren Buffett</h2>${html}`;
}
function bfHtml(s, v, f, c) {
  const n = k => v.tests.filter(x => x.st === k).length, x = v.base, m = v.mos, p0 = y => pct(y, 0, false).replace("+", "");
  const A = v.biz === "gagal" ? ["sell", "TIDAK LAYAK", v.why ? `Belum bisa dipercaya untuk 10 tahun: ${v.why}.` : "Terlalu banyak syarat bisnis dan keuangan yang gagal."]
    : v.biz === "ragu" ? ["neu", "BELUM MEYAKINKAN", "Sebagian syarat kuat, sebagian lemah. Lihat tanda ✕ dan ~ di bawah."]
    : [v.open || m < 0 ? "neu" : "buy", v.open ? "ANGKANYA LAYAK, CEK MOAT DULU" : m < 0 ? "LAYAK DIPEGANG, TAPI SEDANG MAHAL" : "LAYAK DIPEGANG", v.open ? "Sebagian besar ukuran angkanya kuat, tetapi keunggulan bisnisnya belum dinilai." : "Bisnis dan keuangannya memenuhi sebagian besar syarat Buffett."];
  const price = m === null ? "" : m >= E.BF.mos ? "Harga sekarang sudah memberi diskon yang cukup." : m >= 0 ? `Harga wajar, tetapi diskonnya belum 25%. Batas beli ${usd(v.buy)}.` : `Harga sekarang di atas nilai intrinsik. ${v.biz === "gagal" ? "" : `Batas beli ${usd(v.buy)}.`}`;
  const top = Math.max(v.hi || 0, s.price) * 1.06, at = y => (y / top * 100).toFixed(1);
  return `<div class="bfv ${A[0]}"><span>Layak dipegang 10 tahun?</span><b>${A[1]}</b><p>${A[2]} ${price}</p></div>
    <div class="msg bft">${tile("Nilai intrinsik", v.iv ? usd(v.iv) : "–", v.iv ? `per saham, rentang ${usd(v.lo)} – ${usd(v.hi)}` : "tidak bisa dihitung")}${tile("Margin of safety", m === null ? "–" : `<span class="${m >= E.BF.mos ? "up" : m >= 0 ? "" : "down"}">${pct(m, 0)}</span>`, m === null ? "perlu nilai intrinsik" : m < 0 ? `harga ${nf(s.price / v.iv, 1)}× nilainya` : "syarat minimal 25%")}${tile("Batas harga beli", v.buy ? usd(v.buy) : "–", v.buy ? "nilai intrinsik − 25%" : "")}${tile("Perkiraan hasil", v.ret === null ? "–" : `${pct(v.ret, 1, false).replace("+", "")}/th`, v.ret === null ? "" : "bila dibeli sekarang dan asumsi tepat")}</div>
    ${v.iv ? `<div class="bfr" role="img" aria-label="Harga ${usd(s.price)}, nilai intrinsik ${usd(v.iv)}, rentang ${usd(v.lo)} sampai ${usd(v.hi)}"><i style="left:${at(v.lo)}%;width:${(at(v.hi) - at(v.lo)).toFixed(1)}%"></i><u style="left:${at(v.iv)}%"></u><em style="left:${at(s.price)}%"></em></div><div class="bfl"><span><i class="r"></i>rentang nilai</span><span><i class="v"></i>nilai intrinsik</span><span><i class="p"></i>harga ${usd(s.price)}</span></div>` : `<p class="ptxt">Nilai intrinsik tidak dihitung: ${v.why}. Buffett melewati perusahaan yang labanya tidak bisa diperkirakan.</p>`}
    <div class="hh" style="margin-top:12px"><h2>Syarat Buffett <small>${n(1)} lolos · ${n(.5)} sebagian · ${n(0)} gagal · ${n(null)} belum dinilai</small></h2></div>
    <div class="bfc">${[...new Set(v.tests.map(t => t.grp))].map(g => `<div><div class="k">${g}</div>${v.tests.filter(t => t.grp === g).map(t => { const [k, ic, al] = BFI[t.st]; return `<div class="bfi"><span class="${k}" role="img" aria-label="${al}">${ic}</span><p><b>${t.name}</b>${esc(t.txt)}</p></div>`; }).join("")}</div>`).join("")}</div>
    <details class="how"><summary>Cara menghitung</summary><ul>
      <li><b>Owner earnings</b> = laba bersih + penyusutan − belanja modal perawatan, rata-rata 3 tahun terakhir${v.iv ? `: ${usd(x.oe)} per saham` : ""}. Belanja modal perawatan dianggap sebesar penyusutan, karena perusahaan tidak melaporkannya terpisah.${x.cyc ? " Perusahaan ini pernah rugi, jadi labanya dibatasi ROE rata-rata dan pertumbuhannya 3%." : ""}</li>
      ${v.iv ? `<li><b>Pertumbuhan ${pct(x.g, 0, false).replace("+", "")}</b> per tahun selama 5 tahun, lalu turun ke 3%. Diambil dari 75% pertumbuhan laba historis, maksimal 12% (6% bila pernah rugi setahun).</li><li><b>Tingkat diskonto ${pct(x.r, 1, false).replace("+", "")}</b>: minimal 10%, atau obligasi US 10 tahun + 4%.</li><li>Rentang memakai pertumbuhan separuh dan diskonto +1% (bawah), sampai pertumbuhan penuh dan diskonto −1% (atas).</li>` : ""}
      <li>Moat dan "mudah dipahami" adalah pendapat, bukan data${v.open ? "; untuk saham ini belum dinilai" : ` (ditulis ${tgl(Date.parse(c.tanggal))})`}. Buffett sendiri tidak pernah menerbitkan rumus pasti.</li>
      <li>Laporan tahunan ${x.from}–${x.to} dari SEC dan Yahoo Finance${f.cur !== "USD" ? `, dikonversi dari ${esc(f.cur)}` : ""}. Bank dan asuransi dinilai dari laba bersih, tanpa syarat utang dan belanja modal.</li></ul></details>
    <span class="foot">Perkiraan, bukan nasihat keuangan. Ubah sedikit asumsinya dan nilainya ikut berubah; pakai rentangnya, bukan satu angka.</span>`;
}

/* ---------- detail ---------- */
async function open(t) {
  const s = by[t]; if (!s) return; const k = s.tok; S.sheet = t;
  const tx = (INS.tx[t] || []).filter(x => x.usd > 0).slice(0, 6), rng = ok(s.hi52) && s.hi52 > s.lo52 ? (s.price - s.lo52) / (s.hi52 - s.lo52) : null;
  $("detail").innerHTML = `<div class="card-h">${logo(s)}<div class="id"><b>${esc(s.t)}</b><span class="sub">${esc(s.name)} · ${esc(s.industry || s.sector || "")}</span></div><div class="p"><b>${usd(s.price)}</b>${P(s.chg)}</div><button type="button" class="ibtn" id="x" aria-label="Tutup">✕</button></div>
    ${s.stale ? `<div class="note"><b>Harga saham gagal diperbarui.</b> Terakhir ${tglJam(s.at)}.</div>` : ""}
    <div id="chart" role="img" aria-label="Grafik candle harian ${esc(s.t)}"></div><div class="legend"><span><i style="background:#f3ba2f"></i>Rata-rata 50 hari</span><span><i style="background:#a78bfa"></i>Rata-rata 200 hari</span></div>
    ${s.score ? `<section class="panel"><div class="chips" style="margin-bottom:10px"><span class="chip ${{ KUAT: "buy", PANTAU: "neu", LEMAH: "sell" }[s.score.label]}">${s.score.label} ${s.score.total}/100</span>${s.score.filled < 100 ? `<span class="chip dim">${s.score.filled}% bobot terisi</span>` : ""}</div>${parts(s)}<ul class="why" style="margin-top:10px">${reasons(s).map(x => `<li>${x}</li>`).join("")}</ul></section>` : ""}
    ${s.etf ? "" : `<section class="panel" id="bf"><h2>Valuasi ala Warren Buffett</h2><p class="empty">Memuat laporan keuangan…</p></section>`}
    <section class="tokbox"><div class="t"><b>${esc(k.sym)}</b>${liqChip(k)}<span class="num" data-px="${esc(k.sym)}">${usd(tokPx(k))}</span></div>
      <span>Selisih ke saham (${usd(s.ref)}): <span data-prem="${esc(k.sym)}">${P(prem(s), 2)}</span> · volume ${big(k.vol7)}/hari</span>${explain(s)}
      <div class="sim"><label>Simulasi beli $ <input type="number" id="amt" min="5" step="100" value="1000" inputmode="numeric"></label><span id="simOut" aria-live="polite">mengambil order book…</span></div><span class="sub">Simulasi memakai order book Binance; di Tokocrypto bisa berbeda.</span>
      <div class="acts" style="margin-top:6px">${buyBtn(k)}<a href="${tvUrl(s)}" target="_blank" rel="noopener">Buka di TradingView ↗</a></div></section>
    <div class="stats four">${tile("Nilai", big(s.mcap), s.etf ? "aset kelolaan" : "kapitalisasi")}${tile("P/E proyeksi", s.peFwd > 0 ? nf(s.peFwd, 1) + "×" : "–", s.pe > 0 ? `12 bulan: ${nf(s.pe, 1)}×` : "12 bulan: –")}${tile("Target analis", usd(s.target), s.target ? `${pct(s.target / s.price - 1, 0)} · ${s.analysts || 0} analis` : "tidak tersedia")}${tile("Rentang 52 mgg", rng === null ? "–" : pct(rng, 0, false), `${usd(s.lo52)} – ${usd(s.hi52)}`)}
      ${tile("Beta", ok(s.beta) ? nf(s.beta, 2) : "–", "1 = seirama pasar")}${tile("Dividen", s.yld ? pct(s.yld, 2, false) : "–", "per tahun")}${tile("Short", ok(s.short) ? pct(s.short, 1, false) : "–", "dari saham beredar bebas")}${tile("Earnings", s.earn && daysTo(s.earn) >= 0 ? etDay(s.earn, { day: "numeric", month: "short" }) : "–", s.earn ? (s.earnEst ? "perkiraan" : "terjadwal") : "tidak tersedia")}</div>
    ${s.etf ? "" : `<section class="panel"><div class="k">Insider terbaru</div>${tx.map(x => `<div class="row"><span class="chip ${x.k === "buy" ? "buy" : "sell"}">${x.k === "buy" ? "BELI" : "JUAL"}</span><span class="id">${esc(x.who)}<small>${esc(x.role)}</small></span><span class="r">${big(x.usd)}<small class="sub">${etDay(x.t + 432e5, { day: "numeric", month: "short" })}</small></span></div>`).join("") || none("Tidak ada transaksi pasar terbuka dalam 6 bulan")}</section>`}
    <div class="acts">${s.etf ? "" : `<a href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(s.t)}&type=4&owner=only" target="_blank" rel="noopener">Form 4 di SEC</a>`}<a href="https://finance.yahoo.com/quote/${encodeURIComponent(s.t)}" target="_blank" rel="noopener">Yahoo Finance</a></div>
    <p class="foot">Harga saham ${tglJam(s.at)}${s.fAt ? ` · fundamental ${tgl(s.fAt)}` : ""}</p>`;
  const d = $("sheet"); if (!d.open) d.showModal(); d.scrollTop = 0; $("x").focus();
  drawChart(t); sim(k); if (!s.etf) drawBf(s);
}
let lwc;
const loadLwc = () => lwc || (lwc = new Promise((r, j) => { const e = document.createElement("script"); e.src = "vendor/lightweight-charts.js"; e.onload = r; e.onerror = () => { lwc = null; j(new Error("grafik")); }; document.head.append(e); }));
async function drawChart(t) {
  if (chart) { chart.remove(); chart = null; }
  const box = $("chart");
  try {
    const [r] = await Promise.all([fetch(`data/c/${encodeURIComponent(t)}.json`, { cache: "no-cache" }), loadLwc()]);
    if (!r.ok) throw 0;
    const c = await r.json(); if (!box.isConnected) return;
    chart = LightweightCharts.createChart(box, { autoSize: true, layout: { background: { color: "#0c1526" }, textColor: "#8a9bb8", fontFamily: "IBM Plex Mono, monospace", fontSize: 11 }, grid: { vertLines: { visible: false }, horzLines: { color: "#1b2945" } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false }, localization: { locale: "id-ID" } });
    chart.addCandlestickSeries({ upColor: "#16c784", downColor: "#ea3943", borderVisible: false, wickUpColor: "#16c784", wickDownColor: "#ea3943" }).setData(c.map(x => ({ time: x[0], open: x[1], high: x[2], low: x[3], close: x[4] })));
    for (const [n, color] of [[50, "#f3ba2f"], [200, "#a78bfa"]]) if (c.length > n) { let sum = 0; chart.addLineSeries({ color, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }).setData(c.map((x, i) => { sum += x[4] - (i >= n ? c[i - n][4] : 0); return { time: x[0], value: sum / n }; }).slice(n - 1)); }
    chart.timeScale().setVisibleLogicalRange({ from: c.length - 130, to: c.length + 3 });
  } catch { if (box.isConnected) box.innerHTML = none("Grafik gagal dimuat"); }
}
async function sim(k) {
  const out = $("simOut"), inp = $("amt"); let b;
  const show = () => { const v = +inp.value; if (!(v >= 5)) return out.textContent = "minimal $5"; const r = b && E.buyImpact(b.asks.map(x => x.map(Number)), v); out.innerHTML = !r ? "order book tidak tersedia" : r.filled < .999 ? `hanya ${pct(r.filled, 0, false)} terisi dari 100 antrean teratas` : `≈ ${nf(r.qty, 4)} token, rata-rata ${usd(r.avg)}, selip ${pct(r.slip, 2, false)}`; };
  try { const r = await fetch(`https://data-api.binance.vision/api/v3/depth?symbol=${k.pair}&limit=100`); if (r.ok) b = await r.json(); } catch {}
  if (!out.isConnected) return; show(); inp.oninput = show;
}

/* ---------- kerangka ---------- */
const I = { home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", fokus: "M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.300l1.200-6.300L3 9.600l6.300-.8z", saham: "M4 19V9m5 10V5m5 14v-7m5 7V8", token: "M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500", insider: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6", event: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4" };
const VIEWS = { home: ["Beranda", home], fokus: ["Fokus", fokus], saham: ["Saham", saham], token: ["Token", token], insider: ["Insider", insider], event: ["Event", event] };
function nav() { $("nav").innerHTML = Object.entries(VIEWS).map(([k, [n]]) => `<button type="button" class="nb" data-tab="${k}"${k === tab ? ` aria-current="page"` : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[k]}"/></svg>${n}</button>`).join(""); }
function render() {
  const f = document.activeElement?.id, fs = document.activeElement?.dataset?.set, pos = ["q", "tq"].includes(f) ? document.activeElement.selectionStart : null, bars = [...document.querySelectorAll(".fbar")].map(e => e.scrollLeft);
  $("view").innerHTML = `<div class="view">${VIEWS[tab][1]()}<p class="disclaimer">Bukan nasihat keuangan. Saham: Yahoo Finance, tertunda. Token: Binance dan Tokocrypto.</p></div>`;
  document.querySelectorAll(".fbar").forEach((e, i) => { e.scrollLeft = bars[i] || 0; });
  if (tab === "home") { drawHeat(); drawLines(); }
  if (fs) document.querySelector(`[data-set="${fs}"]`)?.focus({ preventScroll: true });
  if (pos !== null && $(f)) { $(f).focus(); $(f).setSelectionRange(pos, pos); }
}
function go(k) { if (k === "earnings") k = "event"; tab = VIEWS[k] ? k : "home"; nav(); render(); scrollTo(0, 0); }
function clock() {
  const old = Date.now() - D.at > 26 * 36e5; $("dot").className = "live" + (wsUp && !old ? "" : " off");
  $("clock").innerHTML = `<span>${PHASE[E.phaseAt(Date.now())]}</span><span class="${old ? "down" : ""}">· saham ${ago(D.at)}</span><span>· token ${wsUp ? "live" : "terputus"}</span>`;
}
function ticker() { const h = D.list.filter(s => s.core).map(s => { const k = s.tok; return `<span class="tk"><b>${k.sym}</b><span class="num" data-px="${k.sym}">${usd(tokPx(k))}</span><span class="num" data-chg="${k.sym}">${P(tokChg(k))}</span></span>`; }).join(""); $("ticker").innerHTML = h + h; }

let dirty = new Set(), pairs;
function flush() {
  for (const p of dirty) { const s = pairs.get(p), k = s.tok, q = n => document.querySelectorAll(`[data-${n}="${k.sym}"]`); q("px").forEach(e => e.textContent = usd(tokPx(k))); q("chg").forEach(e => e.innerHTML = P(tokChg(k))); q("prem").forEach(e => e.innerHTML = P(prem(s), 2)); }
  dirty.clear();
}
function connect() {
  let delay = 2000;
  const start = () => {
    const ws = new WebSocket("wss://data-stream.binance.vision/stream?streams=" + [...pairs.keys()].map(p => p.toLowerCase() + "@miniTicker").join("/"));
    ws.onopen = () => { wsUp = true; delay = 2000; clock(); };
    ws.onmessage = e => { const d = JSON.parse(e.data).data; if (pairs.has(d.s)) { live[d.s] = { p: +d.c, c: +d.o ? d.c / d.o - 1 : null }; dirty.add(d.s); } };
    ws.onclose = () => { wsUp = false; clock(); setTimeout(start, delay); delay = Math.min(delay * 2, 6e4); };
  };
  start();
}
async function pull() { // harga awal, dan cadangan saat WebSocket terputus
  try { const r = await fetch("https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI&symbols=" + encodeURIComponent(JSON.stringify([...pairs.keys()]))); if (r.ok) for (const x of await r.json()) { live[x.symbol] = { p: +x.lastPrice, c: +x.openPrice ? x.lastPrice / x.openPrice - 1 : null }; dirty.add(x.symbol); } flush(); } catch {}
}
async function load() {
  const j = async f => { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); };
  const [d, i, c] = await Promise.all([j("data/stocks.json"), j("data/insider.json"), j("config/calendar.json")]);
  if (D && d.at === D.at) return false;
  D = d; INS = i; CAL = c; by = Object.fromEntries(D.list.map(s => [s.t, s])); pairs = new Map(D.list.flatMap(s => [[s.tok.pair, s]]));
  return true;
}

document.addEventListener("click", e => {
  const q = a => e.target.closest(`[data-${a}]`); let b;
  if (e.target === $("sheet") || e.target.closest("#x")) return $("sheet").close();
  if (b = q("tab")) return void (location.hash = b.dataset.tab);
  if (b = q("copy")) return void navigator.clipboard.writeText(b.dataset.copy).then(() => { b.textContent = "Tersalin ✓"; }, () => { b.textContent = b.dataset.copy; });
  if (b = q("sort")) { const [k, id] = b.dataset.sort.split(":"); S[k] = [id, S[k][0] === id ? -S[k][1] : id === "t" || id === "tok" ? 1 : -1]; return render(); }
  if (b = q("set")) { const [k, v] = b.dataset.set.split(":"); S[k] = v === "true" ? true : v === "false" ? false : v; return render(); }
  if (b = q("more")) { S.more[b.dataset.more] = true; return render(); }
  if (b = q("x")) { const k = "x" + b.dataset.x; S.more[k] = !S.more[k]; return render(); }
  if (e.target.closest("a")) return;
  if (b = q("t")) open(b.dataset.t);
});
document.addEventListener("input", e => { if (e.target.id === "q" || e.target.id === "tq") { S[e.target.id] = e.target.value; render(); } if (e.target.id === "sec" || e.target.id === "tsort") { S[e.target.id] = e.target.value; render(); } });
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (D && tab === "home") { drawHeat(); drawLines(); } }, 150); });
addEventListener("hashchange", () => go(location.hash.slice(1)));

load().then(() => {
  go(location.hash.slice(1)); ticker(); clock(); pull(); connect();
  setInterval(flush, 1000); setInterval(clock, 15000); setInterval(() => { if (!wsUp && !document.hidden) pull(); }, 15000);
  setInterval(() => { if (!document.hidden) load().then(n => { if (n) { render(); ticker(); clock(); } }).catch(() => {}); }, 3e5);
}).catch(e => { $("view").innerHTML = `<div class="panel err">${none(`Data gagal dimuat (${esc(e.message)}). Muat ulang halaman ini.`)}</div>`; $("clock").textContent = "gagal memuat"; });
})();
