# Strategi

Tujuh detektor setup di `src/features/signals/engine/strategies.ts`. Setiap setup membawa arah, stop,
level invalidasi, bukti (teks yang dihitung, bukan template), dan aturan keluar. Setup baru menjadi sinyal
setelah lolos filter ([§ Filter](#filter)) dan gerbang validasi.

**Status validasi** (VALIDATED / PROMISING / NOT VALIDATED / INSUFFICIENT DATA) per pasar × timeframe ×
strategi × arah ada di [backtest-results.md](backtest-results.md) bagian 2 dan di tab Signals. Secara bawaan
hanya kombinasi VALIDATED dan PROMISING yang memberi sinyal.

## Setup

| Strategi | Kapan | Stop | Keluar |
|---|---|---|---|
| **Trend breakout** | Close menembus high/low Donchian 20; EMA20 vs EMA50 searah (dan harga di sisi EMA200 bila tersedia); volume > 1,2× rata-rata; efisiensi tren (ER) > 0,3 searah | 3 ATR | Trailing 5 ATR |
| **Pullback dalam tren** | Dalam tren, beberapa candle terakhir menyentuh EMA20 tanpa close melewati EMA50, lalu close melewati high/low candle sebelumnya; RSI 45–70 (long) | Di balik ekstrem pullback − 0,25 ATR, dibatasi 1–3 ATR | Trailing 4 ATR |
| **Breakout squeeze** | Bollinger di dalam Keltner ≥ 4 dari 10 candle, lalu close menembus band luar dan Donchian dengan volume ≥ 1,5× | 2,5 ATR | Trailing 4 ATR |
| **Momentum** | Tren kuat (ADX ≥ 30), histogram MACD berbalik searah, close di sisi EMA20, RSI 55–78 (long) | 2,5 ATR | TP 1R/2R (50%/50%), maks 20 candle |
| **Mean reversion** | Rezim sideways (ADX < 20, ER < 0,25, volatilitas tidak tinggi), harga di tepi range, pola penolakan atau RSI berbalik dari < 35, ruang ≥ 1R ke tengah | Di balik tepi − 0,5 ATR, 0,75–2,5 ATR | TP 1R/2R (50%/50%), maks 20 candle |
| **Retest S/R** | Level yang baru ditembus (BOS) diuji ulang dan bertahan, struktur searah, candle searah | Di balik level − 1 ATR, 1–3 ATR | Trailing 4 ATR |
| **Reversal** | Change of character + divergensi RSI atau sapuan likuiditas, volume ≥ 1,2× | Di balik swing − 0,25 ATR, 1–3,5 ATR | TP 2R/3R (50%/50%), maks 40 candle |

Untuk short semua kondisi dicerminkan. Dengan trailing stop, TP1–3 (1,5R / 3R / 5R) hanya referensi; posisi
ditutup oleh trailing stop. Strategi tren keluar lewat trailing karena di riset awal take profit cepat merusak
hasil (untung datang dari sedikit trade besar — lihat [trading-signal-design.md](trading-signal-design.md)).

## Filter

`src/features/signals/engine/filters.ts`. "Blokir" = setup tidak menjadi sinyal; "peringatan" = sinyal tetap
keluar dengan faktor risiko yang ditampilkan.

| Filter | Jenis | Isi |
|---|---|---|
| Riwayat candle lengkap | blokir | Tidak ada celah data di 20 candle terakhir |
| Likuiditas | blokir | Nilai transaksi harian di atas minimum pasar |
| Spread | blokir | Spread ≤ 0,3% dan ≤ 0,1R (bila diketahui) |
| Kondisi abnormal | blokir | Candle/gap/volume ekstrem dibanding ATR |
| Volatilitas | blokir bila ekstrem, peringatan bila tinggi | Persentil ATR |
| Chop | blokir (strategi tren) | Efisiensi tren < minimum preset dan ADX < 25 |
| Searah timeframe besar | blokir/peringatan | Tren timeframe utama berlawanan → blokir. Timeframe konfirmasi berlawanan → blokir di Conservative, peringatan di Balanced. Mean reversion & reversal (memang melawan arah) dan preset Aggressive → peringatan saja |
| Skor arah | blokir | Skor arah ≥ minimum preset (mean reversion & reversal −30 poin, karena masuk melawan arah sebelumnya) |
| Momentum | blokir (strategi tren) | RSI tidak melawan arah (long: RSI ≥ 45) |
| Terlalu jauh dari EMA20 (atau RSI > 80 / < 20) | **peringatan** | Dulu blokir; ablasi train+validation menunjukkan memblokir menurunkan expectancy (+0,08–0,11R bila dilepas) |
| Volume | blokir (breakout), peringatan (lainnya) | Breakout: volume ≥ max(1, minimum preset)× rata-rata. Lainnya: volume ≥ 0,6× |
| Fake breakout | blokir (breakout) | Ekor ≥ 50% rentang candle, atau close < 0,1 ATR di luar level |
| Ruang ke level lawan | blokir | Jarak ke S/R lawan ≥ minRoomR × risiko (ablasi: filter paling berguna, −0,20 s/d −0,25R bila dilepas) |
| Biaya | blokir | Biaya bolak-balik ≤ maxCostR |
| Cooldown | blokir | Tidak ada sinyal searah dalam N candle terakhir |
| Flip | blokir | Tidak berbalik arah terlalu cepat setelah sinyal berlawanan |
| Duplikat | blokir | Sinyal searah sebelumnya masih menunggu entry / aktif |
| Sesi | blokir (saham intraday) | Bukan candle pembukaan sesi |
| Aksi korporasi | blokir (saham) | Gap ekstrem dalam 20 candle terakhir (dugaan split/right issue) |
| Validasi | blokir | Kombinasi pasar × TF × strategi × arah belum VALIDATED/PROMISING (bisa dibuka user) |

## Preset

| Parameter | Conservative | Balanced (bawaan) | Aggressive |
|---|---|---|---|
| Skor arah minimal | 70 | 60 | 55 |
| Timeframe besar | konfirmasi & utama searah | utama tidak berlawanan | diabaikan |
| Volume breakout | 1,5× | 1,2× | 1,0× |
| Efisiensi tren | 0,35 | 0,30 | 0,20 |
| Jarak maks ke EMA20 | 2,5 ATR | 3 ATR | 4 ATR |
| Ruang ke level lawan | 2R | 1,5R | 1R |
| Biaya maks | 0,25R | 0,35R | 0,50R |

Status validasi dihitung untuk **Balanced**. Preset lain dan parameter custom memakai status yang sama,
yang tidak teruji untuk config itu — UI menyebutnya saat preset berubah.

## Yang sengaja tidak dipakai

Indikator diuji dengan prinsip "hanya yang menambah nilai terukur". Di kalibrasi (backtest-results bagian 11)
tidak ada komponen skor yang memprediksi arah secara berarti (IC ≈ 0), jadi skor tidak dipakai sebagai
pemicu, hanya sebagai filter minimum dan penjelasan. Sensitivitas: periode EMA/Donchian tidak membuat beda
berarti; trailing 3 ATR jelas lebih buruk dari 4–6 ATR; skor minimum 50/60/70 nyaris tidak berpengaruh.
