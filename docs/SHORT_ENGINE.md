# Engine short (Bitget USDT-M)

Engine yang menilai peluang **short** di kontrak perpetual USDT-M Bitget. Engine hanya menganalisis data
publik Bitget; tidak ada order nyata dan tidak ada API key exchange. Hasilnya dipakai oleh scanner
(`/short`), chart sinyal, paper trading otomatis, dan backtest. Keempatnya memanggil kode yang sama.

Kode: `src/features/short/engine/` (`evaluate.ts`, `sequence.ts`, `series.ts`, `types.ts`), pemindai di
`src/features/short/server/scan.ts`, server function di `src/server/short.ts`.

Versi strategi: `short-v1` (`SHORT_STRATEGY_VERSION`). Versi ini disimpan di setiap sinyal, trade, dan
backtest supaya hasil dari versi lama tidak tercampur dengan versi baru.

## 1. Prinsip

1. **Hanya candle yang sudah close.** Evaluasi dibuat di close candle (`generatedAt = barTime + interval`).
   Candle yang masih berjalan tidak pernah dievaluasi, jadi status di scanner tidak berubah di tengah candle.
2. **Tidak repaint.** Penanda sinyal di chart dihitung ulang dengan urutan yang sama seperti backtest
   (`runShortSequence`), candle demi candle. Data sesudah candle sinyal tidak mengubah sinyal itu.
3. **Timeframe besar (HTF) tanpa melihat masa depan.** Arah HTF hanya memakai candle HTF yang sudah close
   saat candle entry close. Pasangan HTF: 1m→15m, 5m→1h, 15m/30m/1h→4h, 4h→1d, 1d→1w, 1w→tidak ada.
4. **Sinyal idempoten.** Setiap sinyal punya kunci (`signalKey`). Satu sinyal tidak pernah dieksekusi dua kali
   per akun (unique index di `pt_orders`) dan snapshot-nya disimpan sekali di `pt_signals`, tidak ditimpa.

## 2. Skor (confidence)

Confidence adalah **jumlah poin bukti, 0–100**. Ini bukan peluang menang.

Bukti dibagi ke 7 kelompok independen. Setiap kelompok punya batas poin, sehingga indikator yang mirip (mis.
EMA stack dan crossover) tidak bisa menggelembungkan skor:

| Kelompok | Maks | Isi |
|---|---|---|
| `htf` — arah timeframe besar | 20 | arah tren HTF |
| `trend` — tren EMA | 20 | harga di bawah EMA50, EMA 9 < 21 < 50, di bawah EMA200, EMA21 menurun |
| `structure` — struktur & breakdown | 20 | lower high & lower low, break of structure turun, pemicu entry (breakdown / rejection / false breakout) |
| `momentum` | 15 | MACD histogram turun di bawah 0, RSI < 50 dan turun, Stoch RSI berbalik turun, divergensi bearish RSI |
| `volume` — tekanan jual | 10 | volume konfirmasi candle turun, tekanan jual 5 candle |
| `volatility` | 5 | volatilitas melebar ke bawah |
| `market` — funding / OI / order book | 10 | funding positif (long membayar), OI naik saat harga turun, order book berat di sisi jual |

Sebuah kelompok dihitung **mengonfirmasi** bila poinnya ≥ separuh maksimum. Kelompok tanpa data (mis.
`market` di backtest) ditandai `available: false` dan tidak dihitung.

## 3. Syarat wajib (gates)

Semua syarat ini harus lolos untuk SHORT atau STRONG SHORT. Syarat yang gagal menjelaskan kenapa hasilnya WAIT.

1. Data cukup (±210 candle dan indikator siap).
2. Tren timeframe ini turun: close di bawah EMA50 dan EMA21 < EMA50.
3. Ada pemicu: breakdown, rejection, atau false breakout, dan bukan breakdown palsu.
4. Momentum ikut turun (momentum bearish atau histogram MACD menurun).
5. Tidak mengejar harga oversold: RSI ≥ 25 dan jarak ke EMA21 ≤ 3 ATR.
6. Risk-reward net (setelah fee dan slippage) ≥ `minRiskReward` (default 1,5).
7. Ruang ke support terdekat ≥ 1R.

## 4. Klasifikasi

Urutan pemeriksaan:

1. **CLOSE SHORT**: ada sinyal short yang masih aktif, dan close ≥ stop-nya, atau close kembali di atas EMA21
   disertai break of structure naik atau momentum bullish.
2. **WAIT**: data belum cukup.
3. **AVOID SHORT**: ada veto, misalnya funding sangat negatif (< −0,05%, short sudah ramai), HTF sedang naik,
   struktur HH/HL dengan harga di atas EMA50, atau break of structure naik baru saja terjadi.
4. **STRONG SHORT**: semua syarat lolos, confidence ≥ 75, dan ≥ 4 kelompok mengonfirmasi.
5. **SHORT**: semua syarat lolos, confidence ≥ 60, dan ≥ 3 kelompok mengonfirmasi.
6. Selain itu: **WAIT**.

Setelah sinyal terbit, ada cooldown 5 candle sebelum sinyal berikutnya di simbol yang sama.

## 5. Rencana trade

- Entry = close candle sinyal. Zona entry berlaku 3 candle (`expiresAt`); sesudahnya sinyal tidak dipakai
  untuk membuka posisi.
- Stop loss = entry + 1,5 ATR. Bila ada swing high di atas entry dalam jarak ≤ 3,5 ATR, stop ditaruh di
  swing high + 0,25 ATR (minimal entry + 0,8 ATR). Dibulatkan ke tick size kontrak.
- TP1 = 1R, TP2 = 2R (atau titik tengah TP1–TP3 bila TP3 lebih dekat), TP3 = 3R, atau tepat di atas support
  terdekat bila support itu ada di antara 1,1R dan 3R.
- `riskReward` adalah RR ke TP3 setelah fee (0,06% per sisi) dan slippage (0,05% per sisi).
- Invalidasi: close di atas stop, close kembali di atas EMA21 disertai BOS naik, atau entry tidak terisi
  sebelum kedaluwarsa.

## 6. Data pasar

Funding, open interest, dan order book diambil live dari Bitget dan **hanya dipakai untuk candle terakhir**.
Data ini tidak tersedia secara historis, jadi di backtest dan di penanda historis chart kelompok `market`
kosong. Perubahan OI dihitung dari pengamatan yang direkam server sejak proses berjalan.

## 7. Batasan

- Kline WebSocket Bitget hanya tersedia sampai 4h. Untuk 1d dan 1w, chart memperbarui candle berjalan lewat
  REST setiap 60 detik.
- Scanner memindai pair paling likuid (top 20–60 berdasarkan turnover 24 jam), bukan seluruh pasar.
- Skor adalah heuristik transparan, bukan model yang dilatih. Gunakan backtest out-of-sample / walk-forward
  dan jurnal paper trading untuk menilai apakah ada keunggulan nyata.
