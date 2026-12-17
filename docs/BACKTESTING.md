# Backtesting & validasi

Angka lengkap: [backtest-results.md](backtest-results.md) (dibuat otomatis, jangan diedit tangan).
Status validasi yang dipakai app: `src/features/signals/engine/validation-data.ts` (juga dibuat otomatis).

## Cara menjalankan

```bash
bun scripts/signals/download.ts             # crypto harian sejak 2017 + saham IDX/US (cache .cache/signals)
bun scripts/signals/download.ts --intraday  # crypto 15m / 5m / 1m
bun scripts/signals/backtest.ts             # ±7 menit; tulis docs/backtest-results.md + validation-data.ts
bun scripts/signals/backtest.ts --quick     # subset cepat; menimpa backtest-results.md, tidak menulis validation-data.ts
```

Bun 1.4.3 di Windows kadang crash (segfault di runtime, bukan error script) di tengah run penuh — jalankan ulang.

## Data

| Pasar | Aset | Sumber | Rentang |
|---|---|---|---|
| Crypto | BTC ETH BNB XRP ADA DOGE LINK SOL LTC AVAX (vs USDT) | Binance (`data-api.binance.vision`, klines publik) | Harian sejak 2017 (atau listing); 15m untuk 30m/1H/4H; 5m dan 1m untuk BTC & ETH |
| IDX | BBCA BBRI BMRI TLKM ASII UNVR ICBP ADRO ANTM PGAS INDF KLBF | Yahoo Finance chart API | Harian sejak 2010; 60 menit sejak Nov 2023 (batas 730 hari) |
| US | AAPL MSFT NVDA AMZN JPM XOM KO PFE INTC SPY TSLA WMT | Yahoo Finance chart API | Harian sejak 2010; 60 menit sejak Jan 2024 |

Timeframe lain dirakit dari data dasar (4H dari 15m/60m, 1W dari harian, dst.). OHLC saham Yahoo disesuaikan
untuk split, tidak untuk dividen.

**Bias seleksi:** daftar aset adalah aset besar yang masih ada hari ini (survivorship bias). Koin/saham yang
bangkrut atau delisting tidak ikut, jadi hasil cenderung terlalu bagus.

## Pembagian periode

| Data | Train | Validation | Test |
|---|---|---|---|
| Crypto 15m–1W | ≤ Jun 2023 | Jul 2023 – Des 2024 | Jan 2025 – Des 2026 |
| Crypto 5m | 2024 | Jan – Jun 2025 | Jul 2025 – Des 2026 |
| Crypto 1m | Sep 2026 | Okt 2026 | Nov – Des 2026 |
| Saham 1D/1W | ≤ 2018 | 2019 – 2021 | 2022 – 2026 |
| Saham 1H/4H | ≤ Agu 2025 | Sep 2025 – Feb 2026 | Mar – Des 2026 |

Indikator dihitung berjalan dari awal data, jadi candle awal test sudah punya indikator yang "panas" tanpa
melihat data test.

## Eksekusi & biaya

Sama persis dengan app (`lifecycle.ts`): entry paling cepat di open candle berikutnya, stop lebih dulu bila
stop & target di candle yang sama (kecuali data 15m/1m membuktikan sebaliknya), gap terisi di open, biaya
per pasar. Detail: [RISK_MANAGEMENT.md](RISK_MANAGEMENT.md#eksekusi-hipotetis). Paling banyak satu sinyal
terbuka per arah per aset & timeframe; sinyal baru searah tidak muncul selagi yang lama masih menunggu
entry atau aktif.

## Metrik

Per kelompok (pasar × timeframe × strategi × arah × periode): jumlah sinyal & trade, win/loss rate,
rata-rata menang/kalah (R), **expectancy bersih (R)** dan versi kotor, profit factor, interval kepercayaan
95% expectancy (bootstrap blok per bulan, 2.000 ulangan — menghormati korelasi trade di bulan yang sama),
t-stat, return & max drawdown equity pada risiko 1% per trade, Sharpe & Sortino bulanan disetahunkan
(bulan tanpa trade = 0; tidak dilaporkan bila < 6 bulan atau equity habis), lama posisi, kekalahan
beruntun terpanjang, MFE/MAE rata-rata, sinyal per aset per bulan.

Rincian di laporan: per strategi, rezim tren, volatilitas, klasifikasi skor, kekuatan bukti, arah, aset;
ablasi tiap filter; sensitivitas parameter & walk-forward; keterlambatan eksekusi 1 candle; biaya 2×;
pembanding buy & hold dan entry acak dengan exit yang sama; kalibrasi skor (IC, peluang naik per kelompok);
precision/recall sinyal long.

## Kriteria status

Dihitung per **pasar** (crypto / IDX / US) × timeframe × strategi × arah:

| Status | Syarat |
|---|---|
| INSUFFICIENT DATA | Test < 20 trade atau train+validation < 30 trade |
| NOT VALIDATED | Expectancy train+validation ≤ 0, atau expectancy test ≤ 0, atau PF test < 1,1 |
| VALIDATED | Test ≥ 30 trade, PF test ≥ 1,2, batas bawah CI 95% expectancy test > 0 |
| PROMISING | Positif di train+validation dan test, PF test ≥ 1,1, tapi belum lolos VALIDATED |

Secara bawaan app hanya memberi sinyal dari VALIDATED dan PROMISING. Short crypto diuji sebagai perpetual.
Short saham diuji sebagai short **hipotetis** (biaya saham) hanya untuk menilai peringatan bearish; app tidak
memberi entry short saham.

## Hasil run 3 (ringkas)

Semua angka periode **test**, setelah biaya, expectancy dalam R per trade. Angka lengkap di
[backtest-results.md](backtest-results.md).

**Status:** tidak ada kombinasi yang VALIDATED. Empat PROMISING — hanya ini yang memberi sinyal secara bawaan:

| Pasar | TF | Strategi | Arah | Trade test | Expectancy (CI 95%) | PF |
|---|---|---|---|---|---|---|
| Crypto | 4H | Trend breakout | long | 89 | +0,33 (−0,28 … +1,05) | 1,63 |
| Crypto | 1H | Trend breakout | long | 428 | +0,11 (−0,25 … +0,52) | 1,19 |
| Crypto | 15m | Momentum | short (perpetual) | 29 | +0,13 (−0,39 … +0,71) | 1,28 |
| US | 1D | Trend breakout | long | 56 | +0,26 (−0,31 … +0,93) | 1,55 |

Semua CI mencakup nol: positif, tapi belum terbukti. **IDX: tidak ada kombinasi yang lolos** — hampir semua
negatif setelah biaya, jadi saham IDX tidak mendapat sinyal
kecuali user menyalakan "tampilkan sinyal yang belum tervalidasi".

**v1 vs v2 (kondisi identik, test):**

| Pasar · TF | v1 | v2 semua strategi | v2 strategi terpilih* |
|---|---|---|---|
| Crypto 1m | −2,06 (496 trade) | −0,48 (31) | — (0) |
| Crypto 5m | −0,64 (1.506) | −0,30 (563) | — (0) |
| Crypto 15m | −0,15 (2.487) | −0,17 (2.645) | −0,43 (20) |
| Crypto 1H | +0,03 (618) | −0,03 (826) | +0,07 (459) |
| Crypto 4H | **+0,31** (127) | +0,11 (198) | +0,16 (165) |
| Crypto 1D | −0,10 (18) | +0,24 (33) | +0,27 (17) |
| IDX 1D | −0,27 (43) | −0,32 (60) | −0,45 (35) |
| US 1D | +0,44 (63) | +0,47 (89) | +0,52 (80) |

\* dipilih dari train+validation saja (expectancy > 0, ≥ 30 trade).

Kesimpulan jujur: v2 **tidak** lebih untung dari v1 di crypto 4H (timeframe terbaik v1). Keunggulan v2 ada
di tempat lain: jauh lebih sedikit rugi di timeframe pendek (v1 menghabiskan modal di 1m/5m; v2 nyaris diam),
lebih baik di crypto 1D (sampel kecil: 33 vs 18 trade), setara di US 1D, menjelaskan setiap sinyal, dan tahu kapan diam (gerbang validasi
mematikan semua kombinasi yang tidak terbukti, termasuk seluruh IDX).

**Ketahanan (crypto 4H, test):** eksekusi telat 1 candle +0,08R; biaya 2× −0,01R. Keunggulannya tipis —
habis bila biaya nyata dua kali asumsi. US 1D lebih tahan (+0,38 / +0,45).

**Walk-forward (crypto, parameter dipilih ulang tiap 6 bulan):** 4H 473 trade +0,39R (CI −0,15 … +1,12),
1D 87 trade +0,43R (CI −0,17 … +1,06). Konsisten positif, tetap tidak signifikan.

**Pembanding:** periode test crypto adalah pasar turun (buy & hold rata-rata −65% di 4H); v2 4H di persentil
65 dibanding entry acak dengan exit yang sama, 1D persentil 64 — lebih baik dari acak, tapi tidak jauh. US 1D
persentil 51: **tidak lebih baik dari entry acak** dengan trailing stop yang sama; hasil US terutama datang
dari cara keluar dan pasar yang naik (buy & hold +73%).

**Konsentrasi:** US 1D +0,47R rata-rata (89 trade) bertumpu pada NVDA (5 trade, ±30R). Tanpa NVDA ±+0,13R.
Crypto 4H positif terutama dari BNB, AVAX, SOL, XRP; BTC −0,25R.

**Skor:** tidak prediktif (IC ≈ 0 di semua pasar; bagian 11). Dipakai sebagai syarat minimum dan penjelasan saja.

## Keterbatasan statistik

- Tidak ada yang signifikan: semua CI 95% expectancy mencakup nol. Status terbaik adalah "menjanjikan".
- Data test sudah dilaporkan tiga kali (lihat riwayat run) → status sedikit optimistis.
- Survivorship bias pada daftar aset; 10 crypto & 12+12 saham bukan seluruh pasar.
- Trade antar aset berkorelasi (crypto bergerak bersama); CI per bulan memperhitungkan sebagian, tidak semua.
- Sampel kecil: crypto 1D (33 trade test), 1W (1), saham 4H, data 1m hanya 2 bulan test.
- Saham intraday Yahoo hanya ±2 tahun; IDX 60m sejak Nov 2023.
- Biaya adalah asumsi; tidak ada funding perpetual, pajak lain, atau dampak ukuran order.
- Satu set parameter untuk semua aset; tidak dioptimasi per aset (sengaja, untuk mengurangi overfitting).

## Riwayat run — dan kenapa data test tidak lagi "bersih"

Aturan yang dipakai: keputusan desain hanya boleh diambil dari train+validation. Data test dilihat untuk
melaporkan, bukan untuk memilih. Tetapi data test sudah **dilaporkan tiga kali**, dan beberapa perubahan
dibuat sesudah run pertama. Semua perubahan itu tercatat di bawah. Akibatnya status validasi sekarang
sedikit optimistis; uji yang benar-benar out-of-sample adalah **data setelah 17 Desember 2026**
(paper/forward test).

| Run | Perubahan | Diputuskan dari |
|---|---|---|
| 1 (16 Des) | Engine v2 pertama | — |
| 2 (17 Des) | Filter "terlalu jauh dari EMA20" jadi peringatan; PROMISING butuh PF test ≥ 1,1; short saham hipotetis untuk menilai peringatan bearish | Ablasi train+validation (filter). Ambang PF = arah lebih ketat |
| 3 (17 Des) | Status saham dipisah IDX vs US; Sharpe tidak dilaporkan < 6 bulan; backtest tidak lagi memilih antar setup berdasarkan status validasi | Koreksi metodologi (lihat bawah), bukan hasil test |

**Kenapa run 3 perlu.** (1) Menggabungkan IDX dan US membuat strategi saham "menjanjikan" berkat hasil US,
padahal hampir semua kombinasi IDX negatif. Sinyal IDX lalu ikut lolos. (2) Saat beberapa setup lolos di
candle yang sama, engine memilih yang status validasinya terbaik. Status itu berasal dari hasil test run
sebelumnya, jadi di backtest itu bocoran data test. Sekarang urutan itu hanya dipakai di app (gerbang
validasi aktif), dan ada test yang memastikan backtest tidak berubah walau tabel validasi diubah.

Run 1, ringkas (test): crypto 4H v1 +0,31R (127 trade) vs v2 +0,07R (178); US 1D v1 +0,44R vs v2 +0,02R;
crypto 5m/1m keduanya rugi, v2 lebih sedikit (1m: v1 −2,06R pada 496 trade, v2 −0,34R pada 16). PROMISING:
crypto 4H trend breakout & pullback long, crypto 15m momentum short, saham 1D reversal long, saham 1W
trend breakout long. Tidak ada yang VALIDATED.

