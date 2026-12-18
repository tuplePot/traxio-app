# Paper trading (simulasi short futures)

Paper trading adalah **simulasi** short di kontrak USDT-M perpetual Bitget dengan saldo virtual. Harga
berasal dari data publik Bitget; eksekusi terjadi di dalam Traxio. Tidak ada order nyata, tidak ada API key
exchange yang diminta atau disimpan, dan saldo virtual tidak pernah dicampur dengan saldo exchange.

Halaman: `/paper` (Ringkasan, Posisi & Order, Otomasi, Riwayat Trading, Analitik, Backtest) dan tombol
"Paper short" di chart `/short`. Sinyal berasal dari engine short ([SHORT_ENGINE.md](SHORT_ENGINE.md)).

## 1. Kode

| Bagian | Lokasi |
|---|---|
| Matematika posisi, risiko, akun (Decimal) | `src/features/paper/core/` |
| Layanan: order, trigger, funding, jurnal, lease, kejar ketertinggalan | `src/features/paper/server/service.ts` |
| Otomasi | `src/features/paper/server/automation.ts` |
| Loop worker | `src/features/paper/server/runner.ts` |
| Backtest | `src/features/paper/backtest/engine.ts` |
| Statistik (dipakai jurnal dan backtest) | `src/features/paper/analytics.ts` |
| Server function | `src/server/paper.ts` |
| Tabel | `src/db/schema/paper-trading.ts` (`pt_*`, migrasi 0004) |

Semua angka uang, harga, dan qty disimpan sebagai `numeric` dan dihitung dengan Decimal, bukan float.

## 2. Model eksekusi

- **Margin isolated**, leverage 1–125x (dibatasi leverage maksimal kontrak di Bitget).
- **Order market**: terisi di bid terbaik dikurangi slippage (default 0,05% per sisi), dibulatkan ke tick size.
  Order ditolak bila harga lebih tua dari 30 detik.
- **Order limit**: terisi saat bid mencapai harga limit. Margin + fee dicadangkan selama menunggu.
  Limit di bawah bid langsung terisi seperti market. Bisa diberi kedaluwarsa.
- **Fee**: taker untuk market, stop, dan likuidasi; maker untuk limit. Bawaan memakai fee kontrak Bitget,
  bisa diganti di tab Posisi & Order.
- **Ukuran posisi**: berbasis risiko (rugi di stop ≈ % ekuitas, termasuk fee) atau qty langsung,
  dibulatkan ke langkah qty dan dicek terhadap qty/nilai minimal kontrak.
- **Likuidasi**: `(margin + entry × qty) / (qty × (1 + MMR + fee taker))`, dengan MMR dari tier pertama
  kontrak (1% bila data tier tidak ada). Stop loss di atas harga likuidasi ditolak.
- **Take profit bertahap**: tiap TP menutup porsi dari qty awal; TP terakhir menutup sisa. Opsi geser stop
  ke entry setelah TP1, dan trailing stop (langsung aktif atau setelah harga tertentu).
- **Funding** diselesaikan di setiap timestamp funding Bitget selama posisi terbuka, memakai harga mark.

### Urutan trigger yang konservatif

Di dalam satu jendela harga (tick worker, candle 1 menit saat mengejar, atau candle backtest) urutan harga
sebenarnya tidak diketahui. Karena itu trigger diproses dengan urutan hasil terburuk:

1. likuidasi,
2. stop loss / trailing stop,
3. take profit.

Jadi bila stop dan TP sama-sama tersentuh di candle yang sama, **stop dianggap duluan**. Gap di atas stop
terisi di harga pembukaan (lebih buruk dari stop). Trailing stop baru diperbarui dengan low **setelah** stop
dicek, sehingga low candle yang sama tidak mengencangkan stop secara retroaktif.

## 3. Mesin simulasi

Stop, TP, likuidasi, order limit, funding, snapshot ekuitas, dan otomasi diproses di server, bukan di browser:

- **Worker** (`bun run bot` atau `bun run paper`): tick setiap 2 detik dengan harga mark dari WebSocket ticker
  Bitget. High/low di antara tick dikumpulkan supaya stop/TP yang tersentuh sebentar tetap terdeteksi. Bila WS
  putus, mesin memakai REST. `PAPER_ENGINE=off` mematikan mesin di worker bot.
- **Cron** `/api/cron/paper` (pakai `CRON_SECRET`) sebagai cadangan bila worker tidak jalan.
- **Lease**: hanya satu proses (worker atau cron) yang memproses tick pada satu waktu (`pt_engine`).
- **Kejar ketertinggalan**: bila posisi/order tidak diperiksa > 90 detik (mis. server restart), mesin
  memproses candle 1 menit sejak pemeriksaan terakhir secara berurutan, dengan aturan trigger yang sama.
- Ekuitas dicatat setiap 60 detik ke `pt_equity` (kurva ekuitas dan drawdown).

Badge di header `/paper` menunjukkan mesin aktif (tick < 3 menit lalu) atau tidak.

## 4. Otomasi

Saat status RUNNING, mesin memindai setiap candle yang baru close untuk pair dan timeframe yang diizinkan,
lalu membuka posisi dari sinyal SHORT / STRONG SHORT yang lolos semua aturan:

- confidence dan RR minimum,
- risiko per trade, leverage (≤ leverage maksimal), jumlah posisi bersamaan,
- cooldown per pair setelah trade ditutup,
- umur data pasar maksimal,
- sinyal belum kedaluwarsa dan belum pernah dieksekusi (kunci sinyal unik per akun).

Strategi keluar: bertahap 1/3 di TP1–TP3, semua di TP2, semua di TP3, atau 1/2 di TP1 lalu trailing. Stop dari
struktur engine atau entry + N × ATR. Opsional: tutup saat engine memberi CLOSE SHORT, dan batas waktu tahan.

Otomasi **dijeda sendiri** bila rugi hari ini (UTC) melewati batas atau kalah beruntun mencapai batas. Setiap
keputusan, termasuk sinyal yang ditolak beserta alasannya, dicatat di `pt_decisions` dan tampil di tab Otomasi.

## 5. Jurnal dan analitik

Setiap trade tertutup ditulis sekali ke `pt_trades` beserta snapshot sinyal, kondisi pasar, dan indikator saat
entry. Reset akun membuat sesi baru; sesi lama diarsipkan dan tetap bisa dilihat (cakupan "semua sesi").

Statistik (`computeMetrics`) dihitung setelah fee, funding, dan slippage: win rate, profit factor,
expectancy dengan interval kepercayaan 95%, rata-rata R, drawdown maksimal, Sharpe tahunan (hanya bila ≥ 30
hari data), beruntun, durasi. Statistik bisa dikelompokkan per pair, timeframe, versi strategi, rentang
confidence, manual vs otomatis, kondisi pasar, dan bulan.

**Kualitas sampel** selalu ditampilkan: < 30 trade = belum cukup untuk menyimpulkan apa pun, 30–99 = indikasi
awal, ≥ 100 = memadai untuk evaluasi awal.

Jurnal bisa diekspor ke CSV dari tab Riwayat Trading (dibuat di browser).

## 6. Backtest

Backtest memakai engine sinyal, ukuran posisi, dan mekanik posisi yang **sama** dengan paper trading:

- Candle diproses berurutan; sinyal hanya dari candle yang sudah close.
- Sinyal di close candle *i* → order market di open candle *i+1* (+ slippage). Bila open *i+1* sudah di atas
  stop atau di bawah TP1, entry dilewati.
- Stop/TP/likuidasi dicek dengan high/low candle, urutan konservatif (stop duluan). Candle entry juga dicek.
- CLOSE SHORT di close candle *i* → keluar di open candle *i+1*.
- Funding historis Bitget diselesaikan memakai close candle yang memuat timestamp funding sebagai mark.
- Batas rugi harian menghentikan entry baru sampai hari UTC berikutnya; rugi beruntun menghentikan entry selama
  24 jam.

Validasi:

- **Out-of-sample**: rentang dibagi 70% / 30% dengan setting yang sama.
- **Walk-forward**: 4 fold. Tiap fold memilih confidence minimum terbaik di periode train (minimal 10 trade),
  lalu diuji di periode berikutnya. Hanya hasil test yang digabung.

Setiap backtest disimpan di `pt_backtests` dan bisa dibuka lagi dari tab Backtest.

## 7. Batasan

- **Tidak ada order book atau open interest historis.** Di backtest kelompok skor `market` kosong, jadi
  confidence backtest bisa lebih rendah dari confidence live untuk setup yang sama. Funding historis tersedia.
- **Batas 6000 candle per backtest** (termasuk 210 candle pemanasan). Endpoint histori Bitget memberi 100
  candle per permintaan, jadi rentang panjang butuh beberapa detik. Untuk rentang lebih panjang, pakai
  timeframe yang lebih besar.
- **Kline WebSocket hanya sampai 4h.** Chart 1d/1w memperbarui candle berjalan lewat REST setiap 60 detik.
- Simulasi tidak memodelkan antrean order book, partial fill, ADL, atau perubahan tier margin saat posisi
  membesar. Fill market memakai bid terbaik + slippage tetap, bukan kedalaman buku.
- Hasil paper trading dan backtest **bukan jaminan** hasil di akun nyata.
