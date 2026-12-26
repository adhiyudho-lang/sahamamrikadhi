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

let D, INS, by, tab = "home", live = {}, wsUp = false, chart;
const S = { q: "", sec: "", src: "", only: "", sort: ["score", -1], tq: "", tliq: "", tsort: ["vol", -1], ik: "buy", icore: false, more: {} };

/* ---------- token ---------- */
const bs = s => s.tok.find(k => k.kind === "bstock"), ondo = s => s.tok.find(k => k.kind === "ondo");
const tokPx = k => k.pair && live[k.pair] ? live[k.pair].p : k.price;
const tokChg = k => k.pair && live[k.pair] ? live[k.pair].c : k.chg;
// Selisih live hanya sah bila harga saham acuannya masih yang terbaru: data < 20 menit, atau bursa tutup sejak data diambil.
function refFresh() { const n = Date.now(); return n - D.at < 12e5 || (E.phaseAt(n) === "tutup" && E.phaseAt(D.at) === "tutup" && E.market(D.at).next > n); }
const prem = (s, k) => refFresh() ? E.premium(tokPx(k), k, s.ref) : k.prem;
const LIQ = { likuid: "buy", cukup: "neu", tipis: "sell" };
const liqChip = k => k.liq ? `<span class="chip ${LIQ[k.liq]}">${{ likuid: "Likuid", cukup: "Cukup likuid", tipis: "Tipis" }[k.liq]}</span>` : "";
const tokUrl = k => k.kind === "bstock" ? `https://www.binance.com/en/trade/${k.sym}_USDT?type=spot` : `https://www.binance.com/en/alpha/bsc/${k.ca}`;

/* ---------- potongan tampilan ---------- */
const scr = s => s.score ? `<span class="scr ${s.score.label}" title="Skor ${s.score.total} · ${s.score.label}">${s.score.total}</span>${s.etf ? `<span class="sub">tren saja</span>` : ""}` : `<span class="scr" title="Tidak diberi skor">–</span>`;
// Skor ETF hanya dari tren, tidak sebanding dengan saham: diurutkan di bawahnya.
const rank = s => s.score ? s.score.total - (s.etf ? 1000 : 0) : null;
const logo = s => `<span class="logo" aria-hidden="true">${esc(s.t.slice(0, 4))}</span>`;
const row = (s, sub, right) => `<button type="button" class="row" data-t="${esc(s.t)}">${logo(s)}<span class="id"><b>${esc(s.t)}</b><small>${sub}</small></span><span class="r">${right}</span></button>`;
const tile = (k, v, s) => `<div class="ms"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
const head = (h, sm = "") => `<div class="sec-h"><h2>${h}</h2><small>${sm}</small></div>`;
const none = m => `<p class="empty">${m}</p>`;
function spark(a) {
  if (!a || a.length < 5) return "";
  const lo = Math.min(...a), hi = Math.max(...a), pts = a.map((v, i) => `${(i / (a.length - 1) * 300).toFixed(1)},${(44 - (v - lo) / (hi - lo || 1) * 40).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 300 48" preserveAspectRatio="none" role="img" aria-label="Harga 60 hari bursa: ${pct(a[a.length - 1] / a[0] - 1)}"><polyline points="${pts}" fill="none" stroke="${a[a.length - 1] >= a[0] ? "var(--buy)" : "var(--sell)"}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const heatBg = c => { const a = Math.min(Math.abs(c || 0) / .04, 1), m = [38, 50, 76], t = c > 0 ? [10, 122, 80] : [176, 38, 50]; return `rgb(${m.map((v, i) => Math.round(v + (t[i] - v) * (Math.abs(c || 0) < 5e-4 ? 0 : .25 + .75 * a))).join(",")})`; };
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
  const k = bs(s) || ondo(s);
  if (!k) return `<div class="tokbox"><span class="sub">Belum ada token di Binance</span></div>`;
  return `<div class="tokbox"><div class="t"><b>${esc(k.sym)}</b>${liqChip(k)}<span class="num" data-px="${esc(k.sym)}">${usd(tokPx(k))}</span></div>
    <span class="sub">${k.kind === "bstock" ? "Binance Spot" : "Binance Alpha"} · selisih ke saham <span data-prem="${esc(k.sym)}">${P(prem(s, k), 2)}</span>${k.kind === "bstock" ? ` · volume ${big(k.vol7)}/hari` : ""}</span></div>`;
}
const HOW = `<details class="how panel"><summary>Cara skor dihitung</summary><ul>
  <li><b>Tren 40%</b>: posisi terhadap rata-rata 50 dan 200 hari, kinerja 6 bulan dibanding SPY, jarak dari puncak 52 minggu.</li>
  <li><b>Valuasi 25%</b>: P/E proyeksi. 12× ke bawah = 100, 60× ke atas atau rugi = 0. Bisa menyesatkan untuk saham siklikal (memori) dan perusahaan penyimpan crypto (MSTR).</li>
  <li><b>Bisnis 20%</b>: pertumbuhan pendapatan dan margin operasi, masing-masing penuh di 30%.</li>
  <li><b>Insider 15%</b>: pembelian bersih minimal $100 rb = 75, dua pembeli atau lebih = 100. Tanpa transaksi = 50, hanya jual = 40, jual di atas 0,1% nilai perusahaan = 20.</li>
  <li>Komponen tanpa data tidak ditebak; bobotnya dibagi ke komponen lain. ETF hanya dinilai dari tren. ETF leverage dan inverse tidak diberi skor.</li>
  <li>KUAT ≥ 65, PANTAU 45–64, LEMAH &lt; 45. Bobotnya penilaian, belum diuji dengan data historis.</li></ul></details>`;

/* ---------- Beranda ---------- */
function home() {
  const m = E.market(Date.now()), core = D.list.filter(s => s.core), eq = D.list.filter(s => !s.etf && ok(s.ma200)), above = eq.filter(s => s.price > s.ma200).length;
  const adv = D.list.filter(s => !s.etf && s.chg > 0).length, all = D.list.filter(s => !s.etf).length, i = D.idx;
  const top = D.list.filter(s => s.score && !s.etf && s.score.filled >= 85).sort((a, b) => b.score.total - a.score.total).slice(0, 6);
  const buys = D.list.filter(s => s.ins && s.ins.buyUsd >= 1e5 && s.ins.buyUsd > s.ins.sellUsd).sort((a, b) => (b.ins.buyUsd - b.ins.sellUsd) - (a.ins.buyUsd - a.ins.sellUsd)).slice(0, 6);
  const earn = D.list.filter(s => s.earn && daysTo(s.earn) >= 0).sort((a, b) => a.earn - b.earn || b.mcap - a.mcap).slice(0, 6);
  const gap = D.list.filter(s => bs(s) && bs(s).liq !== "tipis" && !s.lev).map(s => [s, prem(s, bs(s))]).filter(x => ok(x[1])).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
  const idx = (k, n, d = 2, inv) => i[k] ? tile(n, nf(i[k].v, d) + (k === "us10y" ? "%" : ""), k === "us10y" ? "imbal hasil" : `<span class="${inv ? "" : cls(i[k].chg)}">${pct(i[k].chg)}</span>`) : "";
  return `<section class="panel glow hero"><div class="k">${PHASE[m.phase]}</div><h1>${m.phase === "buka" ? "Tutup" : "Buka"} ${tglJam(m.next)}</h1>
    <p>${m.phase === "buka" ? "Harga saham tertunda sampai 15 menit dan diperbarui berkala." : "bStocks tetap diperdagangkan 24/7, tetapi selisih harganya bisa melebar selama bursa tutup."}</p>
    <div class="stats four">${idx("spx", "S&amp;P 500", 0)}${idx("ndq", "Nasdaq", 0)}${idx("vix", "VIX (volatilitas)", 1, true)}${idx("us10y", "Obligasi US 10 th", 2)}
    ${tile("Naik hari terakhir", `${adv} / ${all}`, "saham di dashboard ini")}${tile("Di atas MA200", pct(above / eq.length, 0, false), `${above} dari ${eq.length} saham`)}${tile("bStocks US", D.list.filter(bs).length, "di Binance Spot")}${tile("Token Ondo", D.list.filter(ondo).length, "di Binance Alpha")}</div></section>
  ${head("Watchlist inti", `perubahan sesi terakhir, ${etDay(Math.max(...core.map(s => s.at)), { weekday: "long", day: "numeric", month: "short" })}`)}
  <div class="heat">${core.map(s => `<button type="button" class="ht" data-t="${s.t}" style="background:${heatBg(s.chg)}"><b>${s.t}</b><span><span class="num">${usd(s.price)}</span><br><span class="num c">${pct(s.chg)}</span></span></button>`).join("")}</div>
  <div class="grid2">
    <section class="panel"><div class="k">Skor tertinggi</div>${top.map(s => row(s, esc(s.name), scr(s))).join("") || none("Belum ada skor")}</section>
    <section class="panel"><div class="k">Insider beli bersih, 90 hari</div>${buys.map(s => row(s, `${s.ins.buyers} pembeli · jual ${big(s.ins.sellUsd)}`, `<span class="up">+${big(s.ins.buyUsd - s.ins.sellUsd)}</span>`)).join("") || none("Tidak ada pembelian bersih di atas $100 rb")}</section>
    <section class="panel"><div class="k">Earnings terdekat</div>${earn.map(s => row(s, esc(s.name), `${etDay(s.earn, { day: "numeric", month: "short" })}<small class="sub">${s.earnEst ? "perkiraan" : "terjadwal"}</small>`)).join("") || none("Belum ada jadwal")}</section>
    <section class="panel"><div class="k">Selisih token terbesar (bukan yang tipis)</div>${gap.map(([s, p]) => row(s, `${bs(s).sym} ${usd(tokPx(bs(s)))} · saham ${usd(s.ref)}`, P(p, 2))).join("") || none("Belum ada data")}</section>
  </div>${HOW}`;
}

/* ---------- Fokus ---------- */
function fokus() {
  const l = D.list.filter(s => s.core).sort((a, b) => (rank(b) ?? -9999) - (rank(a) ?? -9999));
  return head("Fokus", `${l.length} nama inti, urut skor, ETF di akhir`) + `<div class="cards">${l.map(s => `<article class="card"><div class="card-h">${logo(s)}<div class="id"><b>${s.t}</b><span class="sub">${esc(s.name)}</span></div><div class="p"><b>${usd(s.price)}</b>${P(s.chg)}</div></div>
    ${spark(s.spark)}
    <div class="chips">${s.score ? `<span class="chip ${{ KUAT: "buy", PANTAU: "neu", LEMAH: "sell" }[s.score.label]}">${s.score.label} ${s.score.total}</span>` : ""}${s.etf ? `<span class="chip dim">Skor dari tren saja</span>` : ""}${earnNear(s) ? `<span class="chip neu">Earnings ${daysTo(s.earn)} hari lagi</span>` : ""}</div>
    ${s.score && !s.etf ? parts(s) : ""}<ul class="why">${reasons(s).map(x => `<li>${x}</li>`).join("")}</ul>${tokBox(s)}
    <div class="acts"><button type="button" class="pri" data-t="${s.t}">Lihat detail</button></div></article>`).join("")}</div>${HOW}`;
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
const nameCell = s => `<button type="button" class="tkr">${esc(s.t)}</button><span class="sub">${esc(s.name)}</span>`;
const fc = (k, v, t) => `<button type="button" class="fc" data-set="${k}:${v}" aria-pressed="${String(S[k]) === String(v)}">${t}</button>`;
const match = (s, q) => !q || (s.t + " " + s.name + " " + s.tok.map(k => k.sym).join(" ")).toLowerCase().includes(q.toLowerCase());

function saham() {
  const secs = [...new Set(D.list.map(s => s.sector))].filter(Boolean).sort();
  const l = D.list.filter(s => match(s, S.q) && (!S.sec || s.sector === S.sec) && (!S.only || (S.only === "core" ? s.core : s.score?.label === S.only)) && (!S.src || (S.src === "lev" ? s.lev : s.tok.some(k => k.kind === S.src))));
  const cols = [
    { id: "t", h: "Saham", v: s => s.t, f: nameCell }, { id: "score", h: "Skor", v: rank, f: scr },
    { id: "price", h: "Harga", v: s => s.price, f: s => usd(s.price) }, { id: "chg", h: "1 hari", v: s => s.chg, f: s => P(s.chg) }, { id: "r21", h: "1 bulan", v: s => s.r21, f: s => P(s.r21, 0) }, { id: "r126", h: "6 bulan", v: s => s.r126, f: s => P(s.r126, 0) },
    { id: "ma", h: "vs MA200", v: s => ok(s.ma200) ? s.price / s.ma200 - 1 : null, f: s => P(ok(s.ma200) ? s.price / s.ma200 - 1 : null, 0) },
    { id: "pe", h: "P/E proyeksi", v: s => s.peFwd > 0 ? s.peFwd : null, f: s => s.peFwd > 0 ? nf(s.peFwd, 1) + "×" : s.epsFwd <= 0 && ok(s.epsFwd) ? "rugi" : "–" }, { id: "mcap", h: "Nilai", v: s => s.mcap, f: s => big(s.mcap) },
    { id: "tok", h: "Token", l: 1, v: s => (bs(s) || ondo(s) || {}).sym, f: s => s.tok.map(k => `<span class="chip ${k.kind === "bstock" ? "neu" : "dim"}">${esc(k.sym)}</span>`).join(" ") || "–" }];
  return head("Saham & ETF", `${l.length} dari ${D.list.length} · ketuk baris untuk detail`) + `<div class="fbar"><input type="search" id="q" placeholder="Cari NVDA, Apple…" aria-label="Cari saham" value="${esc(S.q)}"><select id="sec" aria-label="Sektor"><option value="">Semua sektor</option>${secs.map(x => `<option${x === S.sec ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>
    ${fc("only", "", "Semua")}${fc("only", "core", "Inti")}${fc("only", "KUAT", "Kuat")}${fc("only", "PANTAU", "Pantau")}${fc("only", "LEMAH", "Lemah")}</div>
    <div class="fbar">${fc("src", "", "Semua token")}${fc("src", "bstock", "bStocks")}${fc("src", "ondo", "Ondo")}${fc("src", "lev", "ETF leverage")}</div>${table(cols, l, S.sort, "sort")}${HOW}`;
}

/* ---------- Token ---------- */
function token() {
  const l = D.list.filter(s => s.tok.length).flatMap(s => s.tok.map(k => ({ t: s.t, name: s.name, s, k }))).filter(x => match({ t: x.t, name: x.name, tok: [x.k] }, S.tq) && (!S.tliq || (["bstock", "ondo"].includes(S.tliq) ? x.k.kind === S.tliq : x.k.liq === S.tliq)));
  const vol = x => x.k.kind === "bstock" ? x.k.vol7 : x.k.vol24;
  const cols = [
    { id: "t", h: "Token", v: x => x.k.sym, f: x => `<button type="button" class="tkr">${esc(x.k.sym)}</button><span class="sub">${esc(x.name)}</span>` },
    { id: "src", h: "Pasar", l: 1, v: x => x.k.kind, f: x => x.k.kind === "bstock" ? `<span class="chip neu">Spot</span>` : `<span class="chip dim">Alpha · Ondo</span>` },
    { id: "px", h: "Harga token", v: x => tokPx(x.k), f: x => `<span data-px="${esc(x.k.sym)}">${usd(tokPx(x.k))}</span>` }, { id: "ref", h: "Harga saham", v: x => x.s.ref, f: x => usd(x.s.ref) },
    { id: "prem", h: "Selisih", v: x => prem(x.s, x.k), f: x => `<span data-prem="${esc(x.k.sym)}">${P(prem(x.s, x.k), 2)}</span>` }, { id: "chg", h: "24 jam", v: x => tokChg(x.k), f: x => P(tokChg(x.k)) },
    { id: "spr", h: "Spread", v: x => x.k.spread, f: x => ok(x.k.spread) ? pct(x.k.spread, 2, false) : "–" }, { id: "vol", h: "Volume/hari", v: vol, f: x => big(vol(x)) },
    { id: "liq", h: "Likuiditas", l: 1, v: x => ({ likuid: 3, cukup: 2, tipis: 1 }[x.k.liq]), f: x => liqChip(x.k) }];
  return head("Token saham di Binance", refFresh() ? `selisih dihitung live terhadap harga saham terakhir` : `selisih dihitung ${tglJam(D.at)}`) + `
    <div class="note"><b>Sebelum membeli</b><ul>
      <li>Ketersediaan tergantung negara dan akun. Halaman Binance tidak menyebut Indonesia, jadi pastikan dulu di akun Anda.</li>
      <li>bStocks diterbitkan BTech Holdings, afiliasi Binance, dan dijamin 1:1 dengan saham. Anda memegang token, bukan saham langsung.</li>
      <li>Dividen bStocks otomatis menambah saldo token lewat Multiplier, setelah pajak US 30%.</li>
      <li>Satu token Ondo bisa bernilai lebih atau kurang dari 1 saham karena dividen dan stock split. Selisih di sini sudah memperhitungkannya.</li></ul></div>
    <div class="fbar"><input type="search" id="tq" placeholder="Cari NVDAB…" aria-label="Cari token" value="${esc(S.tq)}">${fc("tliq", "", "Semua")}${fc("tliq", "bstock", "bStocks Spot")}${fc("tliq", "ondo", "Ondo Alpha")}${fc("tliq", "likuid", "Likuid")}${fc("tliq", "cukup", "Cukup")}${fc("tliq", "tipis", "Tipis")}</div>
    ${table(cols, l, S.tsort, "tsort")}
    <details class="how panel"><summary>Cara membaca</summary><ul><li><b>Selisih</b>: harga token dibanding perdagangan saham terakhir, termasuk pre-market dan after-hours. Saat bursa tutup, selisih juga memuat berita yang belum tercermin di harga saham.</li><li><b>Volume/hari</b>: bStocks rata-rata 7 hari penuh di Spot. Ondo volume on-chain 24 jam, jadi tidak setara langsung.</li><li><b>Likuiditas</b>: Likuid ≥ $500 rb/hari dengan spread ≤ 0,15%; Cukup ≥ $50 rb dengan spread ≤ 0,5%; selain itu Tipis, pakai limit order.</li></ul></details>`;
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

/* ---------- Earnings ---------- */
function earnings() {
  const l = D.list.filter(s => s.earn && daysTo(s.earn) >= 0 && daysTo(s.earn) <= 100).sort((a, b) => a.earn - b.earn || b.mcap - a.mcap), g = new Map();
  for (const s of l) { const d = etDay(s.earn, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); g.set(d, [...(g.get(d) || []), s]); }
  return head("Jadwal earnings", `${l.length} perusahaan, 100 hari ke depan · tanggal waktu New York`) + `<div class="cards" style="align-items:start">${[...g].map(([d, a]) => `<section class="panel"><div class="k">${d} · ${daysTo(a[0].earn) ? daysTo(a[0].earn) + " hari lagi" : "hari ini"}</div>${a.map(s => row(s, `${esc(s.name)}${s.tok.length ? " · " + esc((bs(s) || ondo(s)).sym) : ""}`, `${ok(s.epsEst) ? "EPS " + nf(s.epsEst, 2) : "–"}<small class="sub">${s.earnEst ? "tanggal perkiraan" : "terjadwal"}</small>`)).join("")}</section>`).join("") || none("Belum ada jadwal")}</div>
    <p class="foot">EPS = rata-rata proyeksi analis dalam mata uang laporan perusahaan. Tanggal perkiraan bisa bergeser; cek situs perusahaan menjelang hari H.</p>`;
}

/* ---------- detail ---------- */
async function open(t) {
  const s = by[t]; if (!s) return;
  const tx = (INS.tx[t] || []).filter(x => x.usd > 0).slice(0, 6), rng = ok(s.hi52) && s.hi52 > s.lo52 ? (s.price - s.lo52) / (s.hi52 - s.lo52) : null;
  $("detail").innerHTML = `<div class="card-h">${logo(s)}<div class="id"><b>${esc(s.t)}</b><span class="sub">${esc(s.name)} · ${esc(s.industry || s.sector || "")}</span></div><div class="p"><b>${usd(s.price)}</b>${P(s.chg)}</div><button type="button" class="ibtn" id="x" aria-label="Tutup">✕</button></div>
    ${s.stale ? `<div class="note"><b>Harga saham gagal diperbarui.</b> Terakhir ${tglJam(s.at)}.</div>` : ""}${s.lev ? `<div class="note"><b>ETF leverage atau inverse.</b> Dirancang untuk pergerakan harian; nilainya bisa tergerus bila disimpan lama.</div>` : ""}
    <div id="chart" role="img" aria-label="Grafik candle harian ${esc(s.t)}"></div><div class="legend"><span><i style="background:#f3ba2f"></i>Rata-rata 50 hari</span><span><i style="background:#a78bfa"></i>Rata-rata 200 hari</span></div>
    ${s.score ? `<section class="panel"><div class="chips" style="margin-bottom:10px"><span class="chip ${{ KUAT: "buy", PANTAU: "neu", LEMAH: "sell" }[s.score.label]}">${s.score.label} ${s.score.total}/100</span>${s.score.filled < 100 ? `<span class="chip dim">${s.score.filled}% bobot terisi</span>` : ""}</div>${parts(s)}<ul class="why" style="margin-top:10px">${reasons(s).map(x => `<li>${x}</li>`).join("")}</ul></section>` : ""}
    ${s.tok.map(k => `<section class="tokbox"><div class="t"><b>${esc(k.sym)}</b><span class="chip dim">${k.kind === "bstock" ? "bStocks · Spot" : "Ondo · Alpha"}</span>${liqChip(k)}<span class="num" data-px="${esc(k.sym)}">${usd(tokPx(k))}</span></div>
      <span>Selisih ke saham (${usd(E.fair(k, s.ref))}): <span data-prem="${esc(k.sym)}">${P(prem(s, k), 2)}</span></span><span class="sub">1 token = ${k.kind === "ondo" ? nf(k.mult, 4) : "1"} saham${k.kind === "bstock" ? ` · volume ${big(k.vol7)}/hari` : ` · volume on-chain 24 jam ${big(k.vol24)}`}</span>
      ${k.pair ? `<div class="sim"><label>Simulasi beli $ <input type="number" id="amt" min="5" step="100" value="1000" inputmode="numeric"></label><span id="simOut" aria-live="polite">mengambil order book…</span></div>` : ""}
      <div class="acts" style="margin-top:6px"><a class="pri" href="${tokUrl(k)}" target="_blank" rel="noopener">Buka ${esc(k.sym)} di Binance</a><button type="button" data-copy="${esc(k.ca)}">Salin alamat kontrak BSC</button></div></section>`).join("") || `<div class="tokbox">Belum ada token di Binance</div>`}
    <div class="stats four">${tile("Nilai", big(s.mcap), s.etf ? "aset kelolaan" : "kapitalisasi")}${tile("P/E proyeksi", s.peFwd > 0 ? nf(s.peFwd, 1) + "×" : "–", s.pe > 0 ? `12 bulan: ${nf(s.pe, 1)}×` : "12 bulan: –")}${tile("Target analis", usd(s.target), s.target ? `${pct(s.target / s.price - 1, 0)} · ${s.analysts || 0} analis` : "tidak tersedia")}${tile("Rentang 52 mgg", rng === null ? "–" : pct(rng, 0, false), `${usd(s.lo52)} – ${usd(s.hi52)}`)}
      ${tile("Beta", ok(s.beta) ? nf(s.beta, 2) : "–", "1 = seirama pasar")}${tile("Dividen", s.yld ? pct(s.yld, 2, false) : "–", "per tahun")}${tile("Short", ok(s.short) ? pct(s.short, 1, false) : "–", "dari saham beredar bebas")}${tile("Earnings", s.earn && daysTo(s.earn) >= 0 ? etDay(s.earn, { day: "numeric", month: "short" }) : "–", s.earn ? (s.earnEst ? "perkiraan" : "terjadwal") : "tidak tersedia")}</div>
    ${s.etf ? "" : `<section class="panel"><div class="k">Insider terbaru</div>${tx.map(x => `<div class="row"><span class="chip ${x.k === "buy" ? "buy" : "sell"}">${x.k === "buy" ? "BELI" : "JUAL"}</span><span class="id">${esc(x.who)}<small>${esc(x.role)}</small></span><span class="r">${big(x.usd)}<small class="sub">${etDay(x.t + 432e5, { day: "numeric", month: "short" })}</small></span></div>`).join("") || none("Tidak ada transaksi pasar terbuka dalam 6 bulan")}</section>`}
    <div class="acts">${s.etf ? "" : `<a href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(s.t)}&type=4&owner=only" target="_blank" rel="noopener">Form 4 di SEC</a>`}<a href="https://finance.yahoo.com/quote/${encodeURIComponent(s.t)}" target="_blank" rel="noopener">Yahoo Finance</a></div>
    <p class="foot">Harga saham ${tglJam(s.at)}${s.fAt ? ` · fundamental ${tgl(s.fAt)}` : ""}</p>`;
  const d = $("sheet"); if (!d.open) d.showModal(); d.scrollTop = 0; $("x").focus();
  drawChart(t); const k = bs(s); if (k) sim(k);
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
const I = { home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", fokus: "M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.300l1.200-6.300L3 9.600l6.300-.8z", saham: "M4 19V9m5 10V5m5 14v-7m5 7V8", token: "M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500", insider: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6", earnings: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4" };
const VIEWS = { home: ["Beranda", home], fokus: ["Fokus", fokus], saham: ["Saham", saham], token: ["Token", token], insider: ["Insider", insider], earnings: ["Earnings", earnings] };
function nav() { $("nav").innerHTML = Object.entries(VIEWS).map(([k, [n]]) => `<button type="button" class="nb" data-tab="${k}"${k === tab ? ` aria-current="page"` : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[k]}"/></svg>${n}</button>`).join(""); }
function render() {
  const f = document.activeElement?.id, pos = ["q", "tq"].includes(f) ? document.activeElement.selectionStart : null, bars = [...document.querySelectorAll(".fbar")].map(e => e.scrollLeft);
  $("view").innerHTML = `<div class="view">${VIEWS[tab][1]()}<p class="disclaimer">Bukan nasihat keuangan. Saham: Yahoo Finance, tertunda. Token: Binance.</p></div>`;
  document.querySelectorAll(".fbar").forEach((e, i) => { e.scrollLeft = bars[i] || 0; });
  if (pos !== null && $(f)) { $(f).focus(); $(f).setSelectionRange(pos, pos); }
}
function go(k) { tab = VIEWS[k] ? k : "home"; nav(); render(); scrollTo(0, 0); }
function clock() {
  const old = Date.now() - D.at > 26 * 36e5; $("dot").className = "live" + (wsUp && !old ? "" : " off");
  $("clock").innerHTML = `<span>${PHASE[E.phaseAt(Date.now())]}</span><span class="${old ? "down" : ""}">· saham ${ago(D.at)}</span><span>· token ${wsUp ? "live" : "terputus"}</span>`;
}
function ticker() { const h = D.list.filter(s => s.core && bs(s)).map(s => { const k = bs(s); return `<span class="tk"><b>${k.sym}</b><span class="num" data-px="${k.sym}">${usd(tokPx(k))}</span><span class="num" data-chg="${k.sym}">${P(tokChg(k))}</span></span>`; }).join(""); $("ticker").innerHTML = h + h; }

let dirty = new Set(), pairs;
function flush() {
  for (const p of dirty) { const [s, k] = pairs.get(p), q = n => document.querySelectorAll(`[data-${n}="${k.sym}"]`); q("px").forEach(e => e.textContent = usd(tokPx(k))); q("chg").forEach(e => e.innerHTML = P(tokChg(k))); q("prem").forEach(e => e.innerHTML = P(prem(s, k), 2)); }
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
  const [d, i] = await Promise.all([j("data/stocks.json"), j("data/insider.json")]);
  if (D && d.at === D.at) return false;
  D = d; INS = i; by = Object.fromEntries(D.list.map(s => [s.t, s])); pairs = new Map(D.list.flatMap(s => s.tok.filter(k => k.pair).map(k => [k.pair, [s, k]])));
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
  if (b = q("t")) open(b.dataset.t);
});
document.addEventListener("input", e => { if (e.target.id === "q" || e.target.id === "tq") { S[e.target.id] = e.target.value; render(); } if (e.target.id === "sec") { S.sec = e.target.value; render(); } });
addEventListener("hashchange", () => go(location.hash.slice(1)));

load().then(() => {
  go(location.hash.slice(1)); ticker(); clock(); pull(); connect();
  setInterval(flush, 1000); setInterval(clock, 15000); setInterval(() => { if (!wsUp && !document.hidden) pull(); }, 15000);
  setInterval(() => { if (!document.hidden) load().then(n => { if (n) { render(); ticker(); clock(); } }).catch(() => {}); }, 3e5);
}).catch(e => { $("view").innerHTML = `<div class="panel err">${none(`Data gagal dimuat (${esc(e.message)}). Muat ulang halaman ini.`)}</div>`; $("clock").textContent = "gagal memuat"; });
})();
