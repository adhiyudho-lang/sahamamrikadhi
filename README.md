# Adhi Stock Terminal

Dashboard saham dan ETF US beserta versi token-nya di Binance. Gaya dan cara kerja mengikuti Adhi Whale Terminal: GitHub Pages, gratis, tanpa API key, hanya membaca data.

Alamat: https://adhiyudho-lang.github.io/sahamamrikadhi/

| Tab | Isi |
|---|---|
| Beranda | Jam bursa (WIB), indeks, heatmap watchlist inti, skor tertinggi, insider, earnings, selisih token |
| Fokus | 20 nama inti: skor, alasan, dan token-nya |
| Saham | Semua saham/ETF US yang punya token, bisa dicari, difilter, diurutkan |
| Token | bStocks (Binance Spot) dan Ondo (Binance Alpha): harga, selisih ke saham, spread, volume, likuiditas |
| Insider | Beli/jual di pasar terbuka oleh direksi dan pemegang besar |
| Earnings | Jadwal 100 hari ke depan |

Ketuk saham untuk grafik, fundamental, simulasi beli dari order book, dan tautan ke Binance.

## Data

| Data | Sumber | Pembaruan |
|---|---|---|
| Harga saham (tertunda ≤ 15 menit) | Yahoo Finance | tiap 30 menit di hari bursa, selain itu 6 jam |
| Candle, fundamental, insider (Form 4), earnings | Yahoo Finance | harian |
| Harga bStocks | Binance Spot, langsung di browser | live |
| Daftar token, multiplier, harga Ondo | Binance | tiap run |

`.github/workflows/pages.yml` mengambil data lalu men-deploy. Data tidak di-commit; isi folder `data/` di repo hanya cadangan awal. Jadwal GitHub bisa terlambat. Bila sumber gagal, data lama dipertahankan bersama jam aslinya.

Yahoo dan daftar token Binance memakai endpoint tidak resmi yang bisa berubah sewaktu-waktu.

## Hitungan (`engine.js`, dites)

- **Skor 0–100**: tren 40, valuasi 25, bisnis 20, insider 15. Bobot adalah penilaian, belum diuji historis. Komponen kosong tidak ditebak.
- **Selisih**: bStocks dibanding 1 saham; Ondo dibanding `multiplier` saham. Acuan = perdagangan saham terakhir, termasuk pre-market/after-hours.
- **Likuiditas**: Likuid ≥ $500 rb/hari dan spread ≤ 0,15%; Cukup ≥ $50 rb dan ≤ 0,5%; selain itu Tipis.
- Hari libur bursa di `engine.js` terisi sampai akhir 2027; perlu ditambah untuk 2028.

## Mengubah

- Watchlist inti: `config/watchlist.json`
- Tes: `node --test tests/*.test.cjs`
- Data baru di komputer sendiri: `node recorder/build.cjs` (`FULL=1` untuk semua), lalu `python3 -m http.server`

Bukan nasihat keuangan.
