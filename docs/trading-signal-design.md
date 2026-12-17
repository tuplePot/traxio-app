# Trading Signal Indicator — Rancangan & Status

Tanggal riset: 14 Desember 2026.

| Phase | Status |
|---|---|
| 1. Riset & rancangan | Disetujui |
| 2. Engine v1 | Selesai, dibekukan di `src/features/signals/baseline/` sebagai pembanding |
| 3. UI v1 | Diganti oleh UI v2 |
| 4. Engine v2 multi-timeframe + backtest | Selesai (17 Desember 2026): [SIGNAL_ENGINE.md](SIGNAL_ENGINE.md), [BACKTESTING.md](BACKTESTING.md) |
| 5. Paper/forward test | Belum — satu-satunya uji yang benar-benar out-of-sample setelah data test dilihat |

Dokumen ini adalah riset awal v1. Bagian 2 menggambarkan kondisi **sebelum** Phase 2; masalah A–D sudah
diperbaiki. Untuk engine yang berjalan sekarang, baca SIGNAL_ENGINE.md.

## 1. Ringkasan

1. **Sinyal layak dikejar di 4H dan 1D, tidak di timeframe pendek.** Di 5M dan 15M semua strategi
   yang diuji rugi setelah biaya. Di 1H hasilnya sekitar impas.
2. **Strategi usulan adalah trend-following**: beli saat breakout searah tren, keluar dengan trailing stop.
   Di 4H (data 2024–2026) hasilnya +0,52R per trade, profit factor 1,60, drawdown 23%. Buy & hold pada
   periode dan koin yang sama −28% dengan drawdown 75%.
3. **Hasil itu belum signifikan secara statistik** (t = 1,5; patokan umum 2). Anggap ini hipotesis yang
   menjanjikan, bukan strategi terbukti.
4. **Win rate-nya rendah, sekitar 34%.** Untung datang dari sedikit trade besar: di 4H sejak 2022, 5% trade
   terbaik menghasilkan lebih besar dari seluruh profit bersih. Take profit cepat merusak strategi ini.
5. **Ada 4 masalah di kode sekarang yang harus dibereskan dulu** (bagian 2), termasuk RSI yang salah hitung.

Istilah: **R** = kelipatan risiko awal. +0,52R berarti rata-rata untung 0,52 × jarak entry ke stop loss.
**ATR** = rata-rata rentang gerak candle.

## 2. Kondisi codebase

| Area | Yang ada sekarang |
|---|---|
| Chart | `lightweight-charts` 5.2, `src/components/charts/TradingViewChart.tsx` (MA20, EMA50, BB, volume, drawing) |
| OHLCV | `getCandles()` di `src/server/market-data.ts`: Binance → Binance Futures → Bybit → OKX → Gate → CoinGecko; Yahoo untuk saham |
| Realtime | `src/lib/websocket.ts` (Binance spot) + `useCandleStream`; sumber lain polling 15–60 detik |
| Indikator | `src/utils/indicators.ts` (SMA, EMA, RSI, MACD, ATR) dan `charts/chart-indicators.ts` |
| Skor yang sudah ada | Tab Analysis, Dashboard, scanner Serok, strategi bot paper trading |
| Notifikasi | Toast, browser, Web Push, Telegram lewat `notify()` di `src/features/bot/engine.ts` |

### Masalah yang harus dibereskan dulu

**A. `calculateRSI` salah hitung** (`src/utils/indicators.ts:37`). Perubahan harga terbaru dijumlahkan dua kali,
sehingga RSI makin lama makin tertarik ke tengah.

| RSI 4H, BTC/ETH/SOL | App | Benar (Wilder) |
|---|---|---|
| Waktu RSI < 35 | 0,00% | 9,97% |
| Waktu RSI > 70 | 0,00% | 6,94% |

Selisih rata-rata 9,4 poin. Dampaknya: kondisi "RSI oversold" di **Serok tidak pernah terpicu** pada tiga koin
itu, dan filter RSI di bot praktis tidak bekerja. Dashboard memakai fungsi yang sama. Tab Analysis punya fungsi
RSI sendiri, jadi tidak terkena bug ini.

**B. Data chart bisa salah tanpa pemberitahuan.** Saat diuji dari laptop ini, `api.binance.com`,
Binance Futures, Bybit, dan OKX gagal karena sertifikatnya tidak cocok (pola khas pemblokiran jaringan).
Gate menolak (403) karena app mengirim `User-Agent` browser palsu. Akibatnya `BTCUSDT 1h` jatuh ke CoinGecko:
48 candle **30 menit** tanpa volume, tetapi berlabel 1H. Sinyal dari data seperti ini tidak berarti.
Yang berhasil diakses dari sini: `data-api.binance.vision` dan `data-stream.binance.vision`, endpoint
data pasar publik milik Binance.

**C. Ganti timeframe merusak realtime.** `disconnect()` lalu `connect()` membuat event `onclose` socket lama
menghapus referensi socket baru. Dalam simulasi: socket baru error saat terbuka, realtime baru hidup lagi sekitar
2 detik kemudian, dan satu koneksi tertinggal terbuka. Satu `disconnect()` juga memutus semua pelanggan,
sehingga stream timeframe besar tidak bisa jalan bersamaan.

**D. Tidak ada penanda candle sudah close.** Field `x` dari Binance dibuang, padahal konfirmasi candle close
bergantung padanya.

### Catatan lain

- Chart memanggil `setData()` untuk seluruh data di setiap tick. Perlu diganti `series.update()`.
- 500 candle terlalu pendek untuk EMA200: 2,21% bar punya status tren yang berbeda dari histori penuh
  (sinyal bisa repaint). Dengan 1000 candle dan 250 pertama hanya untuk pemanasan, sisanya 0,02%.
- Setelah halaman dimuat ulang, sekitar 2% sinyal di ujung kiri window bisa berbeda karena engine tidak tahu BUY
  yang sudah berjalan sebelumnya. App memuat 2000 candle dan menggambar 1000: 1000 candle pertama jadi pemanasan,
  dan pada data uji hasilnya identik dengan histori penuh untuk semua preset (`stableSince`).
- Sudah ada empat skor berbeda di app. Sinyal baru bisa berbeda pendapat dengan tab Analysis: Analysis
  menaikkan skor saat RSI oversold, strategi ini membeli saat harga menembus ke atas.

## 3. Hasil riset

Data: 10 koin (BTC ETH BNB XRP ADA DOGE LINK SOL LTC AVAX), Binance spot 15M, 2020–Desember 2026, ±2,4 juta candle.
Biaya: fee 0,10% + slippage 0,05% per sisi (0,30% bolak-balik). Sinyal dihitung saat candle close, eksekusi di
open berikutnya. **IS** = 2020–2023 (untuk memilih), **OOS** = 2024–2026 (untuk menguji).

### 3.1 Biaya membunuh timeframe pendek

Stop 1,5 ATR, target 2R, BTC, September–Desember 2026:

| Timeframe | ATR median | Biaya | Win rate minimal untuk impas |
|---|---|---|---|
| 1M | 0,05% | 4,04R | 168% (mustahil) |
| 5M | 0,14% | 1,42R | 81% |
| 15M | 0,27% | 0,75R | 58% |
| 30M | 0,39% | 0,51R | 50% |
| 1H | 0,58% | 0,35R | 45% |
| 4H | 1,14% | 0,18R | 39% |
| 1D | 2,90% | 0,07R | 36% |

### 3.2 Skenario "1H tren, 15M setup, 5M entry"

BTC, ETH, SOL, 2024–2026, ditambah syarat tren 4H:

| Entry 5M | Exit | Tanpa biaya | Dengan biaya |
|---|---|---|---|
| Breakout | SL 1,5 ATR, TP 2R | 0,00R | −1,24R |
| Breakout | Trailing 5 ATR | +0,10R | −0,60R |
| Pullback EMA20 | SL 1,5 ATR, TP 2R | +0,04R | −1,29R |
| Pullback EMA20 | Trailing 5 ATR | +0,06R | −0,63R |

Edge-nya ada, tetapi jauh lebih kecil daripada biayanya.

### 3.3 Banyak indikator mengatakan hal yang sama

Korelasi status bullish/bearish di 4H: Close>EMA50 dengan RSI>50 = 0,80; dengan MACD>0 = 0,79;
RSI>50 dengan posisi di Bollinger = 0,80; +DI/−DI dengan RSI = 0,77; MACD dengan Supertrend = 0,71.
Enam indikator setuju di sini bukan enam konfirmasi, melainkan satu konfirmasi yang dihitung enam kali.
Yang membawa informasi terpisah: volume relatif, kekuatan tren (ADX/ER), dan sebagian struktur pasar.

### 3.4 Perbandingan strategi di 4H

| Strategi | IS | OOS | Profit factor OOS |
|---|---|---|---|
| Supertrend flip (kemungkinan mirip indikator MT5) | +1280% | −16% | 1,08 |
| EMA 20/50 cross | +2683% | +5% | 1,25 |
| Pantulan RSI < 30 | −37% | −10% | 0,99 |
| Skor contoh 30/25/15/15/15 ≥ 70, TP 2R | +30% | −50% | 0,79 |
| Bot sekarang (pullback EMA20, TP 2R) | +69% | −38% | 0,79 |
| **Usulan (Balanced)** | **+486%** | **+34%** | **1,60** |
| Buy & hold | +2005% | −28% | – |

### 3.5 Preset usulan per timeframe (OOS)

| Preset | 15M | 1H | 4H | 1D |
|---|---|---|---|---|
| Conservative | −0,12R | +0,03R | +0,53R (n=174) | +0,73R (n=50) |
| Balanced | −0,14R | +0,02R | +0,52R (n=222) | +0,76R (n=63) |
| Aggressive | −0,23R | 0,00R | +0,17R (n=545) | +0,45R (n=90) |

Aturan exit di 4H (OOS): trailing 5 ATR +0,52R; trailing 3 ATR +0,11R; jual 50% di 1,5R menurunkan ke +0,26R;
jual 50% di 3R menurunkan ke +0,33R. Exit tambahan "EMA20 potong EMA50" tidak mengubah apa pun, jadi dibuang.

### 3.6 Walk-forward dan rezim pasar

Latih 24 bulan, uji 6 bulan berikutnya, 72 kombinasi parameter, 2022–2026:

| | Trade | Hasil latih | Hasil uji | Net | Drawdown | Buy & hold |
|---|---|---|---|---|---|---|
| 1H | 1.790 | 0,42R | 0,16R (t 1,1) | +15% | 42% | −49% |
| 4H | 513 | 1,13R | 0,37R (t 1,2) | +51% | 30% | −49% |
| 1D | 156 | 1,22R | 0,29R (t 1,0) | +36% | 38% | −50% |

Hasil uji hanya sepertiga dari hasil latih. Itu ukuran overfitting yang wajar diharapkan.

Rezim (4H, trade walk-forward): bull +0,71R, sideways **−0,55R**, bear −0,24R.

### 3.7 Apakah filter terlalu ketat? (4H, OOS 2024–2026)

| Varian dari Balanced | BUY per koin per bulan | Per trade | Net | Drawdown |
|---|---|---|---|---|
| Balanced | 0,63 | +0,52R | +33% | 24% |
| RVOL > 1,0 | 0,65 | +0,49R | +35% | 24% |
| ER > 0,2 | 0,71 | +0,45R | +34% | 26% |
| Tanpa ER dan RVOL | 0,79 | +0,38R | +28% | 26% |
| Tanpa syarat timeframe besar | 1,06 | +0,46R | +51% | 25% (IS: 35%, Balanced 26%) |
| Aggressive | 1,54 | +0,17R | +25% | 37% |

Semua t ≤ 1,5, jadi selisih antar varian belum bisa dianggap nyata. Sinyal jarang terutama karena pasar:
selama Q1 2026, saat BTC turun 22%, Balanced tidak memberi satu pun BUY di 10 koin.

## 4. Strategi

### Indikator yang dipakai

| Fungsi | Indikator | Alasan |
|---|---|---|
| Arah tren | EMA20, EMA50, EMA200 | Sederhana, stabil, mewakili seluruh kelompok indikator tren |
| Pemicu / struktur | Donchian 20 (tertinggi 20 candle) | Prediktor paling konsisten: 4H +0,33 ATR (IS) dan +0,31 ATR (OOS) |
| Momentum | RSI 14 (Wilder) | Komponen skor saja, bukan pemicu |
| Volume | RVOL = volume / SMA20 volume sebelumnya | Informasi terpisah dari harga |
| Sideways | Efficiency Ratio 20 | Lebih membantu daripada ADX>20 pada uji ablasi 4H |
| Volatilitas & risiko | ATR 14 (Wilder) | Ukuran stop yang menyesuaikan pasar |
| Timeframe besar | EMA20/50 di timeframe atas | Menurunkan drawdown 4H dari 35% ke 26% (OOS) |

### Yang tidak dipakai

| Indikator | Alasan |
|---|---|
| MACD, Supertrend | Redundan dengan EMA (0,6–0,8). MACD tetap tampil di tooltip sebagai info |
| ADX | Arah efeknya berubah antar periode di 1D; digantikan ER |
| Bollinger Bands | Posisi harga di band redundan dengan RSI (0,80) |
| HH/HL berbasis pivot | Efek IS 0,24 hilang di OOS (0,01), dan pivot selalu terlambat. Digantikan Donchian |
| Support/resistance | Dipakai sebagai swing low/high di panel risiko, bukan pemicu sinyal |

### Formula

```
EMA_t   = EMA_(t-1) + 2/(n+1) × (close − EMA_(t-1)),  awal = SMA n
RSI     = 100 − 100 / (1 + RMA(naik,14) / RMA(turun,14))
ATR     = RMA(TrueRange, 14)
HH20    = high tertinggi 20 candle SEBELUM candle ini
RVOL    = volume_t / SMA(volume,20)_(t−1)
ER      = |close_t − close_(t−20)| / Σ|perubahan close| 20 candle
```

### Aturan keputusan (preset Balanced)

**BUY**, semua benar saat candle close:
1. `close > HH20`
2. `EMA20 > EMA50` dan `close > EMA200`
3. Timeframe besar (candle yang sudah close saja): `close > EMA50` dan `EMA20 > EMA50`
4. `RVOL > 1,2`
5. `ER > 0,30`
6. Skor bullish ≥ 70
7. Tidak sedang dalam konteks posisi, dan sudah lewat 5 candle sejak SELL terakhir

**SELL** = keluar dari BUY sebelumnya: harga menyentuh stop. Stop awal = entry − 3 ATR, lalu naik mengikuti
`tertinggi sejak entry − 5 ATR` dan tidak pernah turun.

**WAIT**: selain itu. Panel menampilkan syarat mana yang belum terpenuhi.

SELL sengaja tidak dibuat sebagai ramalan harga turun. Dalam uji, skor bearish ≥ 70 tidak konsisten memprediksi
penurunan (4H: IS −0,13 ATR, OOS +0,05 ATR). Kondisi bearish tanpa posisi tampil sebagai "Bearish, hindari
entry" di panel, bukan panah SELL.

### PREVIEW dan CONFIRMED

- **CONFIRMED**: dihitung hanya dari candle yang sudah close. Panah solid, tidak pernah dipindah atau dihapus.
- **PREVIEW**: candle berjalan. Panah redup berlabel `BUY?`, boleh hilang, tidak memicu notifikasi.

## 5. Skor 0–100

| Komponen | Bobot | Isi (tiap isi bernilai 0–1) |
|---|---|---|
| Tren | 35 | EMA20/50 (35%), close vs EMA200 (30%), timeframe besar (35%; netral = 0,4) |
| Posisi di kanal | 25 | Posisi close di rentang Donchian 20, setengah atas |
| Momentum | 15 | (RSI − 50) / 15 |
| Volume | 15 | (RVOL − 0,8) / 0,8, hanya jika candle searah |
| Efisiensi tren | 10 | (ER − 0,1) / 0,3, hanya jika arah 20 candle searah |

Skor bearish dihitung terpisah dengan cermin dari rumus yang sama.

Skor naik sejalan dengan return 12 candle berikutnya di 4H (dalam ATR):

| Skor | < 30 | 30–50 | 50–70 | 70–85 | 85+ |
|---|---|---|---|---|---|
| IS | −0,01 | 0,18 | 0,30 | 0,50 | 0,71 |
| OOS | −0,06 | −0,10 | 0,05 | 0,34 | 0,59 |

Dua hal yang perlu diketahui:
- **Skor tidak bisa dipakai sendirian.** Beli setiap skor ≥ 70 dengan TP 2R rugi di OOS pada semua timeframe.
- **Setelah lolos syarat BUY, skor hampir tidak menambah kualitas** (0,390R dengan skor ≥ 80, 0,386R tanpa).
  Breakout yang searah tren otomatis sudah berskor tinggi. Perannya lebih untuk menjelaskan daripada menyaring.

Label mengikuti permintaan: 85+ Strong, 70–84 Moderate, 50–69 Weak, < 50 Wait. Tooltip menyebut
skor sebagai "kesesuaian kondisi", bukan probabilitas untung.

## 6. Risk management

| Item | Aturan |
|---|---|
| Entry zone | Close sinyal sampai close + 0,5 ATR. Lebih dari itu = "terlambat" |
| Stop loss | Entry − 3 ATR |
| Level invalidasi | Swing low terakhir yang terkonfirmasi (info, boleh lebih dekat dari SL) |
| TP1 / TP2 | 1,5R / 3R sebagai **level referensi**. Panel menjelaskan bahwa strategi ini diuji tanpa TP |
| Potential loss/profit | Dari nominal yang diisi user, sudah dikurangi fee dan slippage |
| Peringatan biaya | Muncul jika biaya > 0,25R |

Entry zone 0,5 ATR dan swing low adalah usulan desain yang belum diuji. Fee dan slippage bisa diatur;
pajak transaksi belum termasuk. Di fee 0,30% per sisi, hasil 4H turun tetapi tetap positif (+0,19R), sedangkan
1H menjadi −0,22R (uji 2022–2026, tanpa filter volume dan ER).

## 7. Preset

| Parameter | Conservative | Balanced | Aggressive |
|---|---|---|---|
| Donchian | 55 | 20 | 20 |
| Timeframe besar | wajib searah | wajib searah | peringatan saja |
| RVOL minimal | 1,5 | 1,2 | mati |
| ER minimal | 0,35 | 0,30 | mati |
| Skor minimal | 80 | 70 | 60 |
| Stop / trailing (ATR) | 3 / 5 | 3 / 5 | 3 / 4 |
| Cooldown (candle) | 10 | 5 | 2 |

Semua bisa diubah user. Jika diubah, label menjadi "Custom" dan angka backtest bawaan tidak ditampilkan.

## 8. Multi-timeframe

| Chart | Timeframe besar | Status |
|---|---|---|
| 1M, 5M | 15M, 1H | Analisis saja, panah BUY mati secara default |
| 15M, 30M | 1H, 4H | Analisis saja, panah BUY mati secara default |
| 1H | 4H | Eksperimental (impas di OOS) |
| 4H | 1D | **Direkomendasikan** |
| 1D | 1W | Direkomendasikan, sampel kecil (filter 1W: OOS +0,87R, n=42) |

30M dan 1M tidak diuji sebagai strategi penuh; statusnya disimpulkan dari tabel biaya dan hasil 5M/15M.

Sinyal hanya aktif jika sumber data layak: ada volume, interval benar, dan minimal 400 candle. CoinGecko
otomatis ditolak. Saham dari Yahoo boleh tampil dengan label "belum divalidasi", karena riset hanya memakai crypto.

## 9. Arsitektur

```
getCandles (REST, 1000 candle) ─┐
                                ├─► useSignalEngine ─► panah, panel, tooltip
WebSocket (tick + flag close) ──┤        │
Candle timeframe besar ─────────┘        └─► notifikasi (CONFIRMED saja)

engine.step(state, candle) ─► state baru + sinyal
  histori  = step berulang untuk semua candle close
  realtime = satu step saat candle close
  preview  = satu step di salinan state, hasilnya dibuang
  backtest = step yang sama + simulasi eksekusi
```

Satu fungsi `step` untuk semuanya menjamin histori, realtime, dan backtest memakai logika yang sama, dan tiap
candle baru cukup satu langkah tanpa menghitung ulang histori.

### File baru

```
src/features/signals/
  types.ts
  engine/
    indicators.ts     EMA, RMA, RSI, ATR, ER, RVOL, Donchian (inkremental)
    strategy.ts       aturan BUY / SELL / WAIT
    scoring.ts        skor bullish & bearish
    risk.ts           entry zone, SL, TP, R:R, biaya
    engine.ts         step() dan pengelolaan state
    presets.ts
    eligibility.ts    cek kelayakan sumber data & timeframe
    *.test.ts
  backtest/
    simulate.ts, metrics.ts, walk-forward.ts, *.test.ts
  hooks/useSignalEngine.ts
  settings.ts         localStorage, pola sama dengan notifications/preferences.ts
  components/
    SignalPanel.tsx, SignalTooltip.tsx, SignalSettings.tsx, BacktestReport.tsx
src/components/charts/chart-signals.ts    marker (createSeriesMarkers) + garis SL/TP
scripts/backtest-signals.ts
```

### File yang diubah

| File | Perubahan |
|---|---|
| `src/utils/indicators.ts` | Perbaiki RSI + test |
| `src/lib/websocket.ts` | Subscription per stream, unsubscribe, reconnect aman, flag close, host cadangan |
| `src/server/market-data.ts` | Host data publik Binance, hapus User-Agent palsu, tolak interval yang salah |
| `src/types/market.ts`, `src/types/trading.ts` | Flag candle close |
| `src/features/watchlist/hooks/useCandleStream.ts` | 1000 candle, isi celah setelah reconnect |
| `src/features/market-analysis/components/DashboardClient.tsx` | Menyesuaikan API WebSocket baru |
| `src/components/charts/TradingViewChart.tsx` | Prop `signals` opsional, `series.update()` per tick |
| `src/components/charts/ChartTopToolbar.tsx` | Tombol Signals |
| `src/features/watchlist/components/detail/ChartTabContent.tsx` | Menyambungkan hook dan panel |

Tidak ada perubahan database dan tidak ada eksekusi order otomatis.

## 10. Validasi

- **Unit test** tiap modul engine, termasuk RSI/ATR terhadap nilai referensi.
- **Test anti look-ahead**: hasil di candle ke-N harus identik saat data setelah N dipotong.
- **Test konsistensi**: hasil histori = hasil candle satu per satu.
- **Backtest di app**: semua metrik yang diminta, dipisah IS/OOS dan per rezim.
- **Paper trading**: sinyal 4H dicatat maju ke depan. Dengan 10 koin, frekuensinya sekitar 7 sinyal per bulan,
  jadi evaluasi yang berarti butuh 6 bulan atau lebih.
- **Kriteria lanjut**: expectancy maju > 0 setelah biaya, dan drawdown tidak melebihi 1,5× hasil backtest.

## 11. Kelemahan strategi

1. **Belum terbukti signifikan.** t = 1,5 di OOS, dan hasil per trade saling berkorelasi antar koin.
2. **OOS sudah pernah dilihat.** Beberapa varian dibandingkan di data 2024–2026, jadi angkanya cenderung terlalu
   optimis. Ujian yang benar-benar bersih tinggal paper trading ke depan.
3. **Survivorship bias.** Kesepuluh koin adalah yang bertahan sampai sekarang.
4. **Rugi di pasar sideways** (−0,55R). Filter ER mengurangi, tidak menghilangkan.
5. **Berat secara psikologis.** Sekitar 2 dari 3 sinyal rugi. Rugi beruntun mencapai 21 trade di gabungan 10 koin
   (4H, varian tanpa filter volume/ER). Melewatkan satu trade besar bisa menghapus untung setahun.
6. **Entry selalu terlambat** dari titik terendah. Itu harga dari konfirmasi.
7. **Tidak merata.** Hasil 4H 2020–2026 per koin berkisar dari LTC +0,12R sampai XRP +1,32R; tahun 2022 −0,36R.
8. Tidak memperhitungkan berita, likuiditas tipis, atau gangguan exchange.

## 12. Reproduksi

Skrip riset ada di folder sementara dan akan ditulis ulang sebagai `scripts/backtest-signals.ts` di Phase 2:
`C:\Users\yosry\AppData\Local\Temp\claude\s\862664900835\scratchpad\research`
