# Engine sinyal v2 — arsitektur

Engine analisis teknikal multi-timeframe untuk crypto dan saham (IDX & US). Engine hanya menganalisis:
tidak ada order yang dikirim, tidak ada dana yang dipakai, tidak ada API key exchange.

Dokumen terkait: [TRADING_STRATEGIES.md](TRADING_STRATEGIES.md) (setup), [SIGNAL_SCORING.md](SIGNAL_SCORING.md)
(skor & bias), [RISK_MANAGEMENT.md](RISK_MANAGEMENT.md) (rencana trade, biaya, eksekusi),
[BACKTESTING.md](BACKTESTING.md) (metodologi & hasil), [backtest-results.md](backtest-results.md) (angka lengkap).

## 1. Prinsip

1. **Hanya candle close.** Sinyal dibuat saat candle close. Candle yang masih berjalan dihitung di salinan
   state sebagai *preview* (`DEVELOPING`) dan tidak pernah masuk histori.
2. **Tidak repaint.** Field yang ditetapkan saat konfirmasi (harga, skor, rencana, bukti) tidak berubah oleh
   data sesudahnya. Diuji di `engine/engine.test.ts`: histori dipotong di beberapa titik, hasilnya identik.
3. **Tidak melihat masa depan.** Konteks timeframe besar hanya memakai candle yang sudah close pada saat
   candle kecil close (`mtf.ts` → `contextAt`). Pivot struktur baru "diketahui" setelah `pivotStrength`
   candle kanan lewat (`confirmedAt`).
4. **Satu jalur kode.** Histori, realtime, preview, dan backtest memanggil `step()` yang sama. Backtest =
   `runHistory()` atas data lama; hasil realtime candle demi candle = hasil hitung ulang (diuji).
5. **Diam kalau tidak ada keunggulan.** Tanpa setup yang lolos filter, keluarannya WAIT. Data buruk →
   NO TRADE.
6. **Status validasi menempel di tiap sinyal.** Strategi yang belum lolos uji out-of-sample tidak memberi
   sinyal kecuali user menyalakan "Tampilkan sinyal yang belum tervalidasi" (ditandai `*` dan digambar redup).

## 2. Alur per candle

```
candle close ─► indikator (indicators.ts, inkremental O(1))
             ─► struktur: pivot, BOS/CHoCH, retest, sweep, S/R (structure.ts)
             ─► pola candle (patterns.ts)
             ─► rezim tren & volatilitas, kondisi abnormal (regime.ts)
             ─► konteks MTF: tren timeframe konfirmasi & utama (mtf.ts)
             ─► skor bukti bull/bear → skor arah 0–100 (scoring.ts)
             ─► setup strategi (strategies.ts) ─► rencana trade (risk.ts)
             ─► filter (filters.ts) ─► status validasi (validation.ts)
             ─► sinyal + penjelasan (explain.ts)
             ─► siklus hidup sinyal terbuka (lifecycle.ts)
```

## 3. Timeframe

Setiap timeframe punya profil sendiri (`timeframes.ts`): indikator, kekuatan pivot, umur sinyal, cooldown.

| Chart | Konfirmasi | Utama | Gaya | Umur sinyal |
|---|---|---|---|---|
| 1m | 5m | 15m | Scalping | 3 candle |
| 5m | 15m | 1H | Scalping jangka pendek | 3 |
| 15m | 1H | 4H | Intraday | 3 |
| 30m | 1H | 4H | Tren intraday | 3 |
| 1H | 4H | 1D | Swing jangka pendek | 3 |
| 4H | 1D | 1W | Swing | 2 |
| 1D | 1W | Bulanan | Position | 2 |
| 1W | Bulanan | — | Tren jangka panjang | 1 |

Bulanan dirakit dari candle harian (`monthlyFromDaily`); bulan berjalan tidak dianggap close. 1W tidak punya
timeframe makro di atas bulanan: konteks itu dilaporkan "data belum cukup", tidak dikarang.

## 4. Kelas aset (`profiles.ts`)

| Pasar | Short | Sesi | Tick | Biaya per sisi (asumsi) |
|---|---|---|---|---|
| Crypto spot | Tidak (peringatan bearish) | 24/7 | dari data | fee 0,10% + slip 0,05% + ½ spread 0,01% |
| Crypto perpetual | Ya (kalau diizinkan) | 24/7 | dari data | fee 0,05% + slip 0,03% + ½ spread 0,01% |
| IDX | Tidak | Sen–Kam 09:00–12:00 & 13:30–16:00, Jum 09:00–11:30 & 14:00–16:00 WIB (+ pre-closing) | tabel fraksi BEI | beli 0,15% / jual 0,25% + slip 0,05% + ½ tick |
| US | Tidak | 09:30–16:00 ET (ikut DST) | 0,01 (di bawah $1: 0,0001) | jual 0,01% + slip 0,03% + ½ spread 0,02% |

Instrumen yang tidak bisa di-short tidak pernah mendapat sinyal SELL. Setup turun di sana menjadi
**peringatan bearish** (⚠) untuk pemegang posisi.

## 5. Kualitas data (`quality.ts`)

Diperiksa sebelum engine jalan: OHLC tidak valid, candle duplikat, celah (memperhitungkan akhir pekan &
libur saham), lonjakan > 50%, volume nol, candle datar, jumlah candle minimum, data terlambat. Masalah
berat → NO TRADE dengan alasannya. Data tidak pernah dikarang: timeframe yang tidak tersedia dari sumber
ditampilkan "tidak ada data".

## 6. Sesi realtime (`advanceSession`)

- Candle close baru → satu `step()` di salinan state (sesi lama tidak dimutasi; aman untuk React).
- Exchange mengoreksi candle lama → semua candle yang sudah diproses dibandingkan; beda sedikit pun →
  hitung ulang dari awal, lalu sinyal yang hilang dicatat **CANCELLED** dengan log koreksi (tidak dihapus
  diam-diam). Diuji di `engine.test.ts`.
- Konteks timeframe besar belum dimuat → candle terakhir menunggu, tidak dihitung dengan konteks kosong.

## 7. Siklus hidup sinyal (`lifecycle.ts`)

`DEVELOPING → CONFIRMED → ACTIVE → TARGET_REACHED | STOP_LOSS_REACHED | CLOSED`, atau
`CONFIRMED → EXPIRED | INVALIDATED`, atau `CANCELLED` (koreksi data). Aturan eksekusi di
[RISK_MANAGEMENT.md](RISK_MANAGEMENT.md#eksekusi-hipotetis).

## 8. Bias multi-timeframe (`bias.ts`)

Bias keseluruhan bukan voting atau rata-rata polos: 8 timeframe dikelompokkan ke 4 tingkatan berbobot
(makro 1W+1D 40%, swing 4H+1H 30%, intraday 30m+15m 20%, scalping 5m+1m 10%). Konflik makro vs swing
memotong bias setengah. Detail di [SIGNAL_SCORING.md](SIGNAL_SCORING.md#bias-multi-timeframe).

## 9. Persistensi

`signal_records` dan `signal_corrections` (`src/db/schema/signals.ts`, migrasi `drizzle/0003_signal_records.sql`).
Hanya sinyal yang muncul **selagi chart terbuka** (dan perubahan statusnya) yang disimpan, per user.
Kunci idempoten `engineVersion|exchange|symbol|interval|configHash|signalId`. Kolom saat sinyal dibuat
ditulis sekali; hanya kolom siklus hidup yang diperbarui. Server function `recordSignals` /
`listSignalRecords` (`src/server/signals.ts`) mewajibkan login.

## 10. UI

- **Chart** (`useChartSignals`): penanda BUY/SELL/STRONG, ⚠, hasil (+1.8R), developing (?), belum
  tervalidasi (*), zona entry, SL, TP1–3, invalidasi, S/R; kartu detail per penanda; info bar dengan
  "Kenapa WAIT?"; notifikasi saat sinyal terkonfirmasi/selesai.
- **Tab Signals** (`SignalsTabContent`): tabel 8 timeframe, bias keseluruhan, riwayat, rekap per
  timeframe, catatan realtime, dan tabel hasil uji untuk pasar simbol itu.

## 11. Performa

Engine ±6–10 µs per candle (BTC, laptop). 2.000 candle ≈ 20 ms. Tab Signals menghitung 8 timeframe sekali
per refetch dan menyimpan hasil per timeframe; timeframe yang datanya tidak berubah tidak dihitung ulang.

## 12. Batasan yang diketahui

- Tidak ada data order book, funding, open interest, atau berita: engine murni harga & volume.
- Biaya adalah asumsi, bukan tarif broker/exchange user.
- Tick crypto disimpulkan dari data (bisa lebih kasar dari tick exchange sebenarnya).
- Aksi korporasi saham hanya dideteksi dari gap harga. Data uji saham dari Yahoo: OHLC disesuaikan untuk split, tidak untuk dividen (return backtest tidak termasuk dividen).
- Statistik validasi berasal dari 10 crypto, 12 saham IDX, 12 saham US. Aset lain memakai status pasarnya,
  bukan hasil uji aset itu sendiri. Saham bursa lain belum diuji → NOT VALIDATED.
