# Adhi Stock Terminal

Dashboard saham dan ETF US beserta versi token-nya (bStocks) yang tersedia di Tokocrypto. Gaya dan cara kerja mengikuti Adhi Whale Terminal: GitHub Pages, gratis, tanpa API key, hanya membaca data.

Alamat: https://adhiyudho-lang.github.io/sahamamrikadhi/

| Tab | Isi |
|---|---|
| Beranda | Dial Fear & Greed dan VIX, peluang FOMC, ringkasan pasar, heatmap, posisi terhadap MA200, skor tertinggi, insider |
| Fokus | Sub-tab ETF (tanpa leverage, risiko terendah dulu) dan Saham Individu |
| Saham | Semua saham/ETF yang ada di Tokocrypto, bisa dicari, difilter, diurutkan |
| Token | bStocks di Tokocrypto: harga, selisih ke saham, spread, volume, penjelasan, tombol ke Tokocrypto |
| Insider | Beli/jual di pasar terbuka oleh direksi dan pemegang besar |
| Event | Earnings watchlist, semua earnings, dan jadwal makro US (FOMC, CPI, PCE, NFP) |

## Data

| Data | Sumber | Pembaruan |
|---|---|---|
| Harga saham (tertunda ≤ 15 menit) | Yahoo Finance | tiap 30 menit di hari bursa, selain itu 6 jam |
| Candle, fundamental, insider (Form 4), earnings | Yahoo Finance | harian |
| Harga bStocks | Binance Spot, langsung di browser | live |
| Daftar dan penjelasan token | Pengumuman di pusat bantuan Tokocrypto, dicocokkan dengan bStocks aktif di Binance | harian |
| Fear & Greed | feargreedmeter.com | tiap run |
| Peluang FOMC | Kalshi; bunga saat ini dari New York Fed | tiap run |
| VIX, indeks, sektor | Yahoo Finance | tiap run |
| Jadwal makro | `config/calendar.json`, diisi manual sampai akhir 2027 | manual |

`.github/workflows/pages.yml` mengambil data lalu men-deploy. Data tidak di-commit; isi folder `data/` di repo hanya cadangan awal. Jadwal GitHub bisa terlambat. Bila sumber gagal, data lama dipertahankan bersama jam aslinya.

Token hanya hilang dari daftar bila ada pengumuman delisting atau berhenti di Binance. Yahoo, daftar token Binance, dan Fear & Greed memakai halaman atau endpoint tidak resmi yang bisa berubah sewaktu-waktu.

## Hitungan (`engine.js`, dites)

- **Skor 0–100**: tren 40, valuasi 25, bisnis 20, insider 15. Bobot adalah penilaian, belum diuji historis. Komponen kosong tidak ditebak.
- **Kondisi pasar**: lima sinyal (tren S&P 500, luas kenaikan, sentimen, VIX, suku bunga); selisih dua atau lebih menentukan hasil.
- **Tanda MA200** (sama dengan Whale Terminal, dari penutupan harian): di atas > 60 hari bursa; golden cross MA50/MA200 maks. 14 hari lalu; tembus MA200 maks. 7 hari lalu dengan volume ≥ 1,5× rata-rata 20 hari.
- **Valuasi ala Buffett** (detail saham): syarat bisnis, manajemen, keuangan, harga; nilai intrinsik dari owner earnings (10 tahun + nilai sisa), margin of safety, kelayakan 10 tahun. Laporan tahunan dari SEC + Yahoo (`data/bf.json`, diperbarui mingguan). Pendapat soal moat ada di `config/buffett.json` dan boleh diubah.
- **Gejolak**: simpangan baku 60 return harian, disetahunkan.
- **Selisih**: bStocks dibanding 1 saham. Acuan = perdagangan saham terakhir, termasuk pre-market/after-hours.
- **Likuiditas**: Likuid ≥ $500 rb/hari dan spread ≤ 0,15%; Cukup ≥ $50 rb dan ≤ 0,5%; selain itu Tipis.
- Hari libur bursa di `engine.js` terisi sampai akhir 2027; perlu ditambah untuk 2028.

## Mengubah

- Logo: `logos/<TICKER>.webp` (96×96). Token baru tanpa file memakai logo dari FMP, atau huruf ticker bila tidak ada.
- Watchlist inti dan jenis ETF: `config/watchlist.json`
- Tes: `node --test tests/*.test.cjs`
- Data baru di komputer sendiri: `node recorder/build.cjs` (`FULL=1` untuk semua), lalu `python3 -m http.server`

Bukan nasihat keuangan.
