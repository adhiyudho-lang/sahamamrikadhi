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
module.exports = { text, parseToko, parseFng };
