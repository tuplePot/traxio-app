# Hasil backtest engine sinyal v2.0.0

Dibuat 2026-12-17T03:09:25.383Z oleh `scripts/signals/backtest.ts`. Jangan diedit tangan.

**Run 3.** Perubahan sejak run 1: (a) filter `overextended` jadi peringatan, diputuskan dari ablasi train+validation saja; (b) PROMISING kini butuh PF test ≥ 1,1; (c) status validasi saham dipisah per pasar (IDX dan US), karena menggabungkan keduanya membuat sinyal IDX ikut “menjanjikan” berkat hasil saham US; (d) Sharpe/Sortino tidak dilaporkan untuk kurang dari 6 bulan; (e) saat beberapa setup lolos di candle yang sama, backtest tidak lagi memilih berdasarkan status validasi (status itu berasal dari data test — memakainya adalah kebocoran). Data test sudah dilihat di run sebelumnya — riwayat run ada di docs/BACKTESTING.md.

Semua angka setelah biaya (fee + slippage + setengah spread, lihat RISK_MANAGEMENT.md). R = kelipatan risiko awal. *Return = equity dengan risiko 1% per trade, posisi lintas aset tidak dibatasi. CI = bootstrap blok per bulan, 95%.

Split: crypto train ≤ 2023-06 · validation 2023-07–2024-12 · test 2025-01–2026-12; crypto 5m train 2024 · validation 2025-H1 · test 2025-07–2026-12; crypto 1m train 2026-09 · validation 2026-10 · test 2026-11–12; saham 1D/1W train ≤ 2018 · validation 2019–2021 · test 2022–2026; saham 1H/4H train ≤ 2025-08 · validation 2025-09–2026-02 · test 2026-03–12.

## 1. Engine lama (v1) vs engine baru (v2), kondisi evaluasi identik

v1 = preset Balanced yang ada sebelumnya. v2-all = semua strategi v2 dengan filter Balanced (tanpa gerbang validasi). v2-selected = hanya strategi yang expectancy train+validation > 0 dengan ≥ 30 trade (dipilih TANPA melihat test).

### CRYPTO

| TF | Periode | Engine | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1m | trainval | v1 | 951 | 8.8% | -3.07 | [-3.86, -2.27] | 0.08 | 100.0% | -100.0% | – |
| 1m | trainval | v2-all | 5 | 60.0% | -0.03 | [-0.03, -0.03] | 0.87 | 0.9% | -0.1% | – |
| 1m | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1m | test | v1 | 496 | 10.7% | -2.06 | [-2.55, -1.00] | 0.11 | 100.0% | -100.0% | – |
| 1m | test | v2-all | 31 | 22.6% | -0.48 | [-0.49, -0.46] | 0.30 | 15.2% | -14.0% | – |
| 1m | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 5m | trainval | v1 | 1817 | 21.1% | -0.56 | [-0.66, -0.47] | 0.43 | 100.0% | -100.0% | -13.78 |
| 5m | trainval | v2-all | 871 | 27.2% | -0.34 | [-0.42, -0.26] | 0.50 | 95.3% | -95.1% | -7.12 |
| 5m | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 5m | test | v1 | 1506 | 21.7% | -0.64 | [-0.78, -0.52] | 0.42 | 100.0% | -100.0% | -8.37 |
| 5m | test | v2-all | 563 | 29.8% | -0.30 | [-0.38, -0.20] | 0.56 | 83.6% | -82.3% | -4.04 |
| 5m | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 15m | trainval | v1 | 7205 | 28.6% | -0.10 | [-0.17, -0.03] | 0.85 | 100.0% | -100.0% | -0.89 |
| 15m | trainval | v2-all | 7783 | 31.5% | -0.10 | [-0.16, -0.03] | 0.84 | 100.0% | -100.0% | -0.86 |
| 15m | trainval | v2-selected | 43 | 44.2% | +0.40 | [-0.22, +1.06] | 1.89 | 10.3% | +17.5% | 0.51 |
| 15m | test | v1 | 2487 | 27.1% | -0.15 | [-0.29, +0.02] | 0.80 | 99.4% | -98.5% | -0.87 |
| 15m | test | v2-all | 2645 | 30.8% | -0.17 | [-0.27, -0.07] | 0.74 | 99.5% | -99.3% | -2.49 |
| 15m | test | v2-selected | 20 | 15.0% | -0.43 | [-0.99, +0.52] | 0.50 | 11.7% | -8.6% | -0.75 |
| 30m | trainval | v1 | 3178 | 31.2% | +0.04 | [-0.06, +0.14] | 1.06 | 90.4% | +57.8% | 0.44 |
| 30m | trainval | v2-all | 4708 | 33.2% | -0.04 | [-0.11, +0.04] | 0.94 | 98.8% | -92.2% | -0.28 |
| 30m | trainval | v2-selected | 2803 | 33.1% | +0.04 | [-0.06, +0.14] | 1.06 | 86.1% | +63.8% | 0.43 |
| 30m | test | v1 | 1008 | 29.9% | +0.00 | [-0.26, +0.27] | 1.00 | 76.0% | -22.3% | 0.30 |
| 30m | test | v2-all | 1717 | 30.8% | -0.11 | [-0.26, +0.05] | 0.83 | 92.8% | -88.1% | -0.60 |
| 30m | test | v2-selected | 922 | 30.5% | -0.02 | [-0.23, +0.19] | 0.97 | 64.9% | -29.0% | 0.10 |
| 1h | trainval | v1 | 1847 | 33.8% | +0.12 | [-0.01, +0.27] | 1.22 | 74.5% | +576.9% | 0.80 |
| 1h | trainval | v2-all | 2337 | 32.6% | +0.00 | [-0.11, +0.12] | 1.01 | 94.4% | -25.0% | 0.20 |
| 1h | trainval | v2-selected | 1363 | 33.1% | +0.13 | [-0.00, +0.28] | 1.24 | 60.5% | +362.7% | 0.82 |
| 1h | test | v1 | 618 | 29.9% | +0.03 | [-0.29, +0.36] | 1.05 | 60.6% | +6.7% | 0.35 |
| 1h | test | v2-all | 826 | 31.8% | -0.03 | [-0.25, +0.20] | 0.94 | 75.3% | -34.9% | 0.02 |
| 1h | test | v2-selected | 459 | 30.3% | +0.07 | [-0.28, +0.46] | 1.11 | 55.5% | +22.9% | 0.43 |
| 4h | trainval | v1 | 410 | 35.9% | +0.89 | [+0.36, +1.46] | 2.67 | 26.9% | +2493.6% | 1.23 |
| 4h | trainval | v2-all | 632 | 38.6% | +0.70 | [+0.28, +1.20] | 2.30 | 32.2% | +5017.7% | 1.27 |
| 4h | trainval | v2-selected | 528 | 40.5% | +0.85 | [+0.37, +1.42] | 2.64 | 25.0% | +5453.5% | 1.32 |
| 4h | test | v1 | 127 | 35.4% | +0.31 | [-0.29, +1.11] | 1.55 | 21.7% | +43.6% | 0.72 |
| 4h | test | v2-all | 198 | 33.3% | +0.11 | [-0.32, +0.60] | 1.19 | 35.9% | +19.7% | 0.39 |
| 4h | test | v2-selected | 165 | 35.2% | +0.16 | [-0.24, +0.56] | 1.28 | 26.2% | +25.8% | 0.54 |
| 1d | trainval | v1 | 83 | 49.4% | +1.73 | [+0.47, +3.47] | 5.14 | 6.9% | +277.1% | 0.96 |
| 1d | trainval | v2-all | 151 | 41.1% | +1.33 | [+0.47, +2.46] | 3.76 | 14.3% | +535.7% | 0.83 |
| 1d | trainval | v2-selected | 100 | 45.0% | +1.60 | [+0.66, +2.77] | 4.79 | 12.6% | +347.3% | 0.99 |
| 1d | test | v1 | 18 | 16.7% | -0.10 | [-0.92, +1.44] | 0.85 | 11.4% | -2.3% | -0.18 |
| 1d | test | v2-all | 33 | 33.3% | +0.24 | [-0.49, +0.87] | 1.43 | 6.6% | +7.6% | 0.49 |
| 1d | test | v2-selected | 17 | 29.4% | +0.27 | [-0.65, +1.46] | 1.49 | 8.0% | +4.3% | 0.40 |
| 1w | trainval | v1 | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | trainval | v2-all | 27 | 48.1% | +1.93 | [-0.16, +4.52] | 4.98 | 5.0% | +62.0% | 0.60 |
| 1w | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | test | v1 | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | test | v2-all | 1 | 100.0% | +0.02 | [–, –] | ∞ | 0.0% | +0.0% | – |
| 1w | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |

### IDX

| TF | Periode | Engine | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1h | trainval | v1 | 157 | 24.8% | -0.43 | [-0.65, -0.21] | 0.47 | 50.4% | -49.6% | -2.58 |
| 1h | trainval | v2-all | 149 | 30.9% | -0.27 | [-0.48, -0.02] | 0.62 | 34.9% | -34.3% | -1.55 |
| 1h | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1h | test | v1 | 40 | 25.0% | -0.56 | [-0.75, -0.39] | 0.33 | 20.2% | -20.2% | -4.01 |
| 1h | test | v2-all | 47 | 36.2% | -0.40 | [-0.76, -0.06] | 0.48 | 18.1% | -17.3% | -2.57 |
| 1h | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 4h | trainval | v1 | 58 | 24.1% | -0.32 | [-0.61, -0.01] | 0.56 | 17.8% | -17.3% | -1.41 |
| 4h | trainval | v2-all | 78 | 23.1% | -0.53 | [-0.74, -0.34] | 0.32 | 35.7% | -34.4% | -3.32 |
| 4h | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 4h | test | v1 | 12 | 0.0% | -0.93 | [-1.08, -0.78] | 0.00 | 10.6% | -10.6% | -3.79 |
| 4h | test | v2-all | 13 | 15.4% | -0.98 | [-1.31, -0.44] | 0.03 | 12.0% | -12.0% | -2.58 |
| 4h | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1d | trainval | v1 | 121 | 33.9% | +0.30 | [-0.13, +0.78] | 1.53 | 14.9% | +38.6% | 0.38 |
| 1d | trainval | v2-all | 191 | 31.9% | +0.02 | [-0.25, +0.35] | 1.04 | 20.7% | +1.3% | 0.05 |
| 1d | trainval | v2-selected | 121 | 30.6% | +0.09 | [-0.32, +0.54] | 1.16 | 16.1% | +9.5% | 0.13 |
| 1d | test | v1 | 43 | 25.6% | -0.27 | [-0.56, +0.03] | 0.51 | 11.1% | -11.1% | -0.79 |
| 1d | test | v2-all | 60 | 25.0% | -0.32 | [-0.60, -0.04] | 0.48 | 17.8% | -17.8% | -1.05 |
| 1d | test | v2-selected | 35 | 22.9% | -0.45 | [-0.75, -0.10] | 0.32 | 14.6% | -14.6% | -1.11 |
| 1w | trainval | v1 | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | trainval | v2-all | 53 | 50.9% | +0.49 | [+0.09, +0.89] | 2.36 | 3.5% | +28.6% | 0.65 |
| 1w | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | test | v1 | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | test | v2-all | 22 | 31.8% | -0.18 | [-0.64, +0.38] | 0.73 | 6.8% | -4.0% | -0.32 |
| 1w | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |

### US

| TF | Periode | Engine | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1h | trainval | v1 | 246 | 35.8% | +0.03 | [-0.18, +0.28] | 1.06 | 23.0% | +5.2% | 0.22 |
| 1h | trainval | v2-all | 244 | 37.3% | +0.05 | [-0.10, +0.21] | 1.09 | 16.7% | +10.0% | 0.39 |
| 1h | trainval | v2-selected | 105 | 43.8% | +0.28 | [-0.04, +0.64] | 1.57 | 10.5% | +31.8% | 1.05 |
| 1h | test | v1 | 87 | 37.9% | -0.04 | [-0.35, +0.30] | 0.92 | 17.3% | -4.2% | -0.24 |
| 1h | test | v2-all | 89 | 36.0% | -0.10 | [-0.49, +0.27] | 0.83 | 18.8% | -9.9% | -0.55 |
| 1h | test | v2-selected | 44 | 40.9% | -0.11 | [-0.63, +0.37] | 0.82 | 14.4% | -5.1% | -0.45 |
| 4h | trainval | v1 | 80 | 30.0% | -0.01 | [-0.49, +0.50] | 0.99 | 15.9% | -1.7% | 0.02 |
| 4h | trainval | v2-all | 69 | 33.3% | +0.18 | [-0.31, +0.64] | 1.33 | 9.5% | +11.5% | 0.48 |
| 4h | trainval | v2-selected | 31 | 41.9% | +0.20 | [-0.34, +0.66] | 1.50 | 3.2% | +6.1% | 0.52 |
| 4h | test | v1 | 26 | 38.5% | +0.12 | [-0.45, +0.60] | 1.23 | 6.1% | +2.6% | 0.44 |
| 4h | test | v2-all | 22 | 22.7% | -0.04 | [-0.71, +1.16] | 0.95 | 11.1% | -1.4% | -0.11 |
| 4h | test | v2-selected | 5 | 20.0% | +0.60 | [-1.71, +8.06] | 1.59 | 5.0% | +2.7% | 0.42 |
| 1d | trainval | v1 | 191 | 45.0% | +0.58 | [+0.23, +0.92] | 2.27 | 11.6% | +187.5% | 0.87 |
| 1d | trainval | v2-all | 263 | 45.6% | +0.58 | [+0.26, +0.89] | 2.21 | 12.2% | +322.5% | 0.93 |
| 1d | trainval | v2-selected | 226 | 45.1% | +0.65 | [+0.29, +1.04] | 2.36 | 10.4% | +300.8% | 0.91 |
| 1d | test | v1 | 63 | 41.3% | +0.44 | [-0.16, +1.08] | 1.96 | 7.4% | +30.2% | 0.56 |
| 1d | test | v2-all | 89 | 42.7% | +0.47 | [-0.13, +1.18] | 1.96 | 9.5% | +47.0% | 0.58 |
| 1d | test | v2-selected | 80 | 42.5% | +0.52 | [-0.15, +1.32] | 2.05 | 9.5% | +46.3% | 0.58 |
| 1w | trainval | v1 | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | trainval | v2-all | 79 | 48.1% | +1.20 | [+0.36, +2.40] | 3.68 | 5.6% | +138.1% | 0.65 |
| 1w | trainval | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | test | v1 | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |
| 1w | test | v2-all | 35 | 34.3% | +0.29 | [-0.37, +0.99] | 1.51 | 4.9% | +9.7% | 0.39 |
| 1w | test | v2-selected | 0 | – | – | [–, –] | – | 0.0% | +0.0% | – |

## 2. Status validasi per strategi (sumber validation-data.ts)

Kriteria: INSUFFICIENT_DATA jika test < 20 trade atau train+val < 30; NOT_VALIDATED jika expectancy train+val ≤ 0 atau test ≤ 0; VALIDATED jika test ≥ 30 trade, PF ≥ 1,2 dan batas bawah CI > 0; PROMISING jika PF test ≥ 1,1; selain itu NOT_VALIDATED. Short crypto diuji sebagai perpetual (biaya 0,05%/sisi). Short saham = short HIPOTETIS dengan biaya saham, hanya untuk menilai peringatan bearish (app tidak memberi entry short saham).
| Pasar | TF | Strategi | Arah | Trade T+V | Exp T+V | Trade test | Exp test | CI test | PF test | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CRYPTO | 1m | TREND_BREAKOUT | long | 4 | -0.14 | 18 | -0.55 | [-0.80, -0.36] | 0.23 | INSUFFICIENT_DATA |
| CRYPTO | 1m | TREND_BREAKOUT | short | 51 | -0.60 | 157 | -0.16 | [-0.19, -0.13] | 0.77 | NOT_VALIDATED |
| CRYPTO | 1m | TREND_PULLBACK | long | 0 | – | 2 | -0.61 | [-0.61, -0.61] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1m | TREND_PULLBACK | short | 10 | -0.13 | 36 | -0.13 | [-0.17, -0.10] | 0.76 | INSUFFICIENT_DATA |
| CRYPTO | 1m | MOMENTUM | long | 0 | – | 1 | -0.94 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1m | MOMENTUM | short | 1 | -0.86 | 3 | -0.13 | [-0.63, +0.86] | 0.69 | INSUFFICIENT_DATA |
| CRYPTO | 1m | RANGE_REVERSION | short | 0 | – | 1 | -0.27 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1m | SR_RETEST | long | 0 | – | 1 | -1.35 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1m | SR_RETEST | short | 1 | -1.24 | 3 | -0.09 | [-0.62, +0.17] | 0.56 | INSUFFICIENT_DATA |
| CRYPTO | 1m | REVERSAL | long | 1 | +0.43 | 9 | -0.16 | [-0.46, +2.24] | 0.70 | INSUFFICIENT_DATA |
| CRYPTO | 1m | REVERSAL | short | 15 | -0.08 | 18 | -0.04 | [-0.06, +0.00] | 0.91 | INSUFFICIENT_DATA |
| CRYPTO | 5m | TREND_BREAKOUT | long | 621 | -0.32 | 385 | -0.32 | [-0.45, -0.17] | 0.54 | NOT_VALIDATED |
| CRYPTO | 5m | TREND_BREAKOUT | short | 1092 | -0.22 | 915 | -0.22 | [-0.33, -0.11] | 0.68 | NOT_VALIDATED |
| CRYPTO | 5m | TREND_PULLBACK | long | 74 | -0.28 | 62 | -0.32 | [-0.69, +0.05] | 0.54 | NOT_VALIDATED |
| CRYPTO | 5m | TREND_PULLBACK | short | 301 | -0.19 | 264 | -0.14 | [-0.32, +0.06] | 0.78 | NOT_VALIDATED |
| CRYPTO | 5m | SQUEEZE_BREAKOUT | long | 9 | -0.50 | 3 | -0.28 | [-1.34, +1.84] | 0.69 | INSUFFICIENT_DATA |
| CRYPTO | 5m | SQUEEZE_BREAKOUT | short | 24 | -0.06 | 19 | -0.20 | [-0.82, +0.53] | 0.70 | INSUFFICIENT_DATA |
| CRYPTO | 5m | MOMENTUM | long | 6 | -1.16 | 3 | +0.45 | [-1.06, +3.19] | 1.73 | INSUFFICIENT_DATA |
| CRYPTO | 5m | MOMENTUM | short | 11 | -0.02 | 14 | -0.36 | [-0.92, +0.36] | 0.47 | INSUFFICIENT_DATA |
| CRYPTO | 5m | RANGE_REVERSION | long | 3 | -0.46 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 5m | RANGE_REVERSION | short | 15 | -0.45 | 6 | +0.33 | [-0.65, +1.06] | 2.14 | INSUFFICIENT_DATA |
| CRYPTO | 5m | SR_RETEST | long | 10 | -0.84 | 6 | -0.17 | [-1.30, +0.72] | 0.73 | INSUFFICIENT_DATA |
| CRYPTO | 5m | SR_RETEST | short | 60 | -0.46 | 44 | -0.50 | [-0.83, -0.07] | 0.37 | NOT_VALIDATED |
| CRYPTO | 5m | REVERSAL | long | 148 | -0.35 | 104 | -0.23 | [-0.43, +0.02] | 0.61 | NOT_VALIDATED |
| CRYPTO | 5m | REVERSAL | short | 230 | -0.20 | 203 | -0.09 | [-0.24, +0.06] | 0.84 | NOT_VALIDATED |
| CRYPTO | 15m | TREND_BREAKOUT | long | 4756 | -0.04 | 1477 | -0.12 | [-0.25, +0.01] | 0.83 | NOT_VALIDATED |
| CRYPTO | 15m | TREND_BREAKOUT | short | 4138 | -0.14 | 1999 | -0.05 | [-0.18, +0.11] | 0.93 | NOT_VALIDATED |
| CRYPTO | 15m | TREND_PULLBACK | long | 843 | -0.27 | 289 | -0.17 | [-0.41, +0.07] | 0.74 | NOT_VALIDATED |
| CRYPTO | 15m | TREND_PULLBACK | short | 1522 | -0.24 | 604 | -0.11 | [-0.32, +0.12] | 0.83 | NOT_VALIDATED |
| CRYPTO | 15m | SQUEEZE_BREAKOUT | long | 170 | -0.10 | 59 | -0.31 | [-0.57, -0.02] | 0.51 | NOT_VALIDATED |
| CRYPTO | 15m | SQUEEZE_BREAKOUT | short | 215 | -0.08 | 101 | -0.05 | [-0.45, +0.46] | 0.92 | NOT_VALIDATED |
| CRYPTO | 15m | MOMENTUM | long | 43 | +0.40 | 20 | -0.43 | [-0.99, +0.52] | 0.50 | NOT_VALIDATED |
| CRYPTO | 15m | MOMENTUM | short | 75 | +0.23 | 29 | +0.13 | [-0.39, +0.71] | 1.28 | PROMISING |
| CRYPTO | 15m | RANGE_REVERSION | long | 60 | -0.47 | 10 | -0.27 | [-0.92, +0.12] | 0.58 | INSUFFICIENT_DATA |
| CRYPTO | 15m | RANGE_REVERSION | short | 124 | -0.19 | 64 | -0.36 | [-0.55, -0.14] | 0.47 | NOT_VALIDATED |
| CRYPTO | 15m | SR_RETEST | long | 408 | -0.17 | 84 | -0.47 | [-0.72, -0.16] | 0.45 | NOT_VALIDATED |
| CRYPTO | 15m | SR_RETEST | short | 593 | -0.12 | 290 | +0.11 | [-0.26, +0.55] | 1.15 | NOT_VALIDATED |
| CRYPTO | 15m | REVERSAL | long | 1503 | -0.16 | 706 | -0.24 | [-0.32, -0.15] | 0.61 | NOT_VALIDATED |
| CRYPTO | 15m | REVERSAL | short | 1815 | -0.13 | 779 | -0.14 | [-0.25, -0.03] | 0.77 | NOT_VALIDATED |
| CRYPTO | 30m | TREND_BREAKOUT | long | 2803 | +0.04 | 922 | -0.02 | [-0.23, +0.19] | 0.97 | NOT_VALIDATED |
| CRYPTO | 30m | TREND_BREAKOUT | short | 2189 | -0.09 | 1041 | +0.07 | [-0.11, +0.27] | 1.12 | NOT_VALIDATED |
| CRYPTO | 30m | TREND_PULLBACK | long | 540 | -0.16 | 207 | -0.26 | [-0.49, -0.02] | 0.63 | NOT_VALIDATED |
| CRYPTO | 30m | TREND_PULLBACK | short | 922 | -0.10 | 387 | -0.02 | [-0.30, +0.26] | 0.97 | NOT_VALIDATED |
| CRYPTO | 30m | SQUEEZE_BREAKOUT | long | 127 | -0.03 | 51 | +0.33 | [-0.48, +1.14] | 1.54 | NOT_VALIDATED |
| CRYPTO | 30m | SQUEEZE_BREAKOUT | short | 121 | -0.03 | 66 | +0.24 | [-0.29, +0.85] | 1.43 | NOT_VALIDATED |
| CRYPTO | 30m | MOMENTUM | long | 33 | -0.51 | 14 | -0.20 | [-0.94, +0.93] | 0.73 | INSUFFICIENT_DATA |
| CRYPTO | 30m | MOMENTUM | short | 39 | -0.36 | 21 | -0.25 | [-0.56, +0.24] | 0.53 | NOT_VALIDATED |
| CRYPTO | 30m | RANGE_REVERSION | long | 45 | -0.21 | 12 | -0.93 | [-1.21, -0.59] | 0.08 | INSUFFICIENT_DATA |
| CRYPTO | 30m | RANGE_REVERSION | short | 80 | -0.24 | 34 | +0.34 | [+0.05, +0.69] | 1.95 | NOT_VALIDATED |
| CRYPTO | 30m | SR_RETEST | long | 271 | -0.29 | 94 | -0.20 | [-0.64, +0.33] | 0.76 | NOT_VALIDATED |
| CRYPTO | 30m | SR_RETEST | short | 378 | -0.08 | 190 | -0.03 | [-0.28, +0.24] | 0.96 | NOT_VALIDATED |
| CRYPTO | 30m | REVERSAL | long | 889 | -0.10 | 417 | -0.24 | [-0.33, -0.15] | 0.62 | NOT_VALIDATED |
| CRYPTO | 30m | REVERSAL | short | 947 | -0.09 | 417 | -0.01 | [-0.12, +0.11] | 0.99 | NOT_VALIDATED |
| CRYPTO | 1h | TREND_BREAKOUT | long | 1281 | +0.13 | 428 | +0.11 | [-0.25, +0.52] | 1.19 | PROMISING |
| CRYPTO | 1h | TREND_BREAKOUT | short | 912 | -0.01 | 521 | +0.02 | [-0.24, +0.27] | 1.03 | NOT_VALIDATED |
| CRYPTO | 1h | TREND_PULLBACK | long | 250 | -0.18 | 73 | +0.01 | [-0.49, +0.48] | 1.01 | NOT_VALIDATED |
| CRYPTO | 1h | TREND_PULLBACK | short | 369 | -0.11 | 206 | +0.05 | [-0.35, +0.54] | 1.08 | NOT_VALIDATED |
| CRYPTO | 1h | SQUEEZE_BREAKOUT | long | 82 | +0.19 | 31 | -0.57 | [-0.82, -0.20] | 0.19 | NOT_VALIDATED |
| CRYPTO | 1h | SQUEEZE_BREAKOUT | short | 80 | -0.11 | 34 | -0.16 | [-0.59, +0.35] | 0.69 | NOT_VALIDATED |
| CRYPTO | 1h | MOMENTUM | long | 15 | -0.46 | 6 | -0.12 | [-0.95, +0.89] | 0.79 | INSUFFICIENT_DATA |
| CRYPTO | 1h | MOMENTUM | short | 24 | +0.04 | 18 | -0.50 | [-0.76, -0.19] | 0.23 | INSUFFICIENT_DATA |
| CRYPTO | 1h | RANGE_REVERSION | long | 29 | -0.26 | 11 | -0.45 | [-1.02, +0.26] | 0.39 | INSUFFICIENT_DATA |
| CRYPTO | 1h | RANGE_REVERSION | short | 47 | -0.43 | 23 | -0.36 | [-0.90, +0.13] | 0.49 | NOT_VALIDATED |
| CRYPTO | 1h | SR_RETEST | long | 197 | -0.28 | 50 | -0.53 | [-0.77, -0.27] | 0.32 | NOT_VALIDATED |
| CRYPTO | 1h | SR_RETEST | short | 161 | -0.22 | 105 | +0.13 | [-0.51, +0.96] | 1.17 | NOT_VALIDATED |
| CRYPTO | 1h | REVERSAL | long | 483 | -0.12 | 227 | -0.12 | [-0.29, +0.03] | 0.80 | NOT_VALIDATED |
| CRYPTO | 1h | REVERSAL | short | 505 | -0.00 | 219 | -0.10 | [-0.30, +0.12] | 0.83 | NOT_VALIDATED |
| CRYPTO | 4h | TREND_BREAKOUT | long | 343 | +1.15 | 89 | +0.33 | [-0.28, +1.05] | 1.63 | PROMISING |
| CRYPTO | 4h | TREND_BREAKOUT | short | 209 | -0.07 | 138 | +0.07 | [-0.37, +0.50] | 1.15 | NOT_VALIDATED |
| CRYPTO | 4h | TREND_PULLBACK | long | 57 | +0.93 | 19 | +0.43 | [-0.49, +2.07] | 1.83 | INSUFFICIENT_DATA |
| CRYPTO | 4h | TREND_PULLBACK | short | 108 | -0.16 | 53 | +0.34 | [-0.22, +1.07] | 1.76 | NOT_VALIDATED |
| CRYPTO | 4h | SQUEEZE_BREAKOUT | long | 29 | +0.23 | 7 | +0.50 | [-0.72, +2.05] | 1.89 | INSUFFICIENT_DATA |
| CRYPTO | 4h | SQUEEZE_BREAKOUT | short | 15 | -0.26 | 5 | +0.06 | [-0.79, +1.37] | 1.13 | INSUFFICIENT_DATA |
| CRYPTO | 4h | MOMENTUM | long | 5 | +0.26 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 4h | MOMENTUM | short | 3 | -0.61 | 2 | +1.54 | [-0.98, +4.07] | 4.14 | INSUFFICIENT_DATA |
| CRYPTO | 4h | RANGE_REVERSION | long | 14 | -0.12 | 9 | -0.39 | [-1.10, +0.34] | 0.48 | INSUFFICIENT_DATA |
| CRYPTO | 4h | RANGE_REVERSION | short | 11 | +0.09 | 2 | +0.61 | [-0.07, +1.30] | 18.56 | INSUFFICIENT_DATA |
| CRYPTO | 4h | SR_RETEST | long | 56 | -0.23 | 17 | -0.25 | [-1.03, +1.37] | 0.72 | INSUFFICIENT_DATA |
| CRYPTO | 4h | SR_RETEST | short | 46 | -0.20 | 29 | -0.53 | [-0.80, -0.31] | 0.23 | NOT_VALIDATED |
| CRYPTO | 4h | REVERSAL | long | 128 | +0.03 | 57 | -0.20 | [-0.51, +0.16] | 0.67 | NOT_VALIDATED |
| CRYPTO | 4h | REVERSAL | short | 123 | -0.28 | 48 | -0.20 | [-0.48, +0.11] | 0.61 | NOT_VALIDATED |
| CRYPTO | 1d | TREND_BREAKOUT | long | 100 | +1.60 | 17 | +0.27 | [-0.65, +1.46] | 1.49 | INSUFFICIENT_DATA |
| CRYPTO | 1d | TREND_BREAKOUT | short | 49 | +0.01 | 15 | +0.09 | [-0.41, +0.53] | 1.44 | INSUFFICIENT_DATA |
| CRYPTO | 1d | TREND_PULLBACK | long | 13 | -0.77 | 2 | -0.58 | [-1.04, -0.12] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1d | TREND_PULLBACK | short | 13 | +1.09 | 4 | -0.13 | [-0.72, +0.69] | 0.69 | INSUFFICIENT_DATA |
| CRYPTO | 1d | SQUEEZE_BREAKOUT | long | 6 | +5.98 | 5 | +0.53 | [-1.02, +2.05] | 1.90 | INSUFFICIENT_DATA |
| CRYPTO | 1d | SQUEEZE_BREAKOUT | short | 2 | +0.10 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1d | MOMENTUM | long | 1 | -0.60 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1d | MOMENTUM | short | 0 | – | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1d | RANGE_REVERSION | long | 0 | – | 1 | +1.43 | [–, –] | ∞ | INSUFFICIENT_DATA |
| CRYPTO | 1d | SR_RETEST | long | 12 | +0.50 | 2 | -1.06 | [-1.07, -1.05] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1d | SR_RETEST | short | 14 | -0.76 | 3 | +2.11 | [+0.54, +3.35] | ∞ | INSUFFICIENT_DATA |
| CRYPTO | 1d | REVERSAL | long | 19 | +0.48 | 6 | +0.41 | [-0.67, +1.87] | 1.95 | INSUFFICIENT_DATA |
| CRYPTO | 1d | REVERSAL | short | 11 | +0.06 | 3 | +0.01 | [-1.03, +1.04] | 1.02 | INSUFFICIENT_DATA |
| CRYPTO | 1w | TREND_BREAKOUT | long | 13 | +1.36 | 1 | +0.02 | [–, –] | ∞ | INSUFFICIENT_DATA |
| CRYPTO | 1w | TREND_BREAKOUT | short | 3 | -0.41 | 3 | -0.73 | [-0.73, -0.73] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1w | TREND_PULLBACK | long | 5 | +5.50 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1w | TREND_PULLBACK | short | 1 | -1.01 | 1 | -1.01 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1w | SQUEEZE_BREAKOUT | long | 2 | -0.39 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1w | SQUEEZE_BREAKOUT | short | 1 | -0.93 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1w | SR_RETEST | long | 2 | +2.93 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1w | SR_RETEST | short | 8 | -0.24 | 2 | -0.78 | [-1.01, -0.55] | 0.00 | INSUFFICIENT_DATA |
| CRYPTO | 1w | REVERSAL | long | 5 | +0.39 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| CRYPTO | 1w | REVERSAL | short | 2 | -1.00 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1h | TREND_BREAKOUT | long | 91 | -0.38 | 29 | -0.48 | [-0.80, -0.27] | 0.39 | NOT_VALIDATED |
| IDX | 1h | TREND_BREAKOUT | short | 113 | -0.30 | 42 | -0.12 | [-0.48, +0.19] | 0.80 | NOT_VALIDATED |
| IDX | 1h | TREND_PULLBACK | long | 18 | -0.44 | 4 | -0.68 | [-1.17, -0.12] | 0.07 | INSUFFICIENT_DATA |
| IDX | 1h | TREND_PULLBACK | short | 27 | -0.11 | 12 | -0.04 | [-0.98, +0.89] | 0.93 | INSUFFICIENT_DATA |
| IDX | 1h | SQUEEZE_BREAKOUT | long | 2 | -1.35 | 3 | -1.28 | [-2.83, +1.01] | 0.21 | INSUFFICIENT_DATA |
| IDX | 1h | SQUEEZE_BREAKOUT | short | 2 | -1.76 | 1 | -1.25 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| IDX | 1h | MOMENTUM | long | 6 | -0.95 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1h | MOMENTUM | short | 2 | +0.55 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1h | SR_RETEST | long | 2 | +5.44 | 1 | -1.34 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| IDX | 1h | SR_RETEST | short | 4 | +0.03 | 2 | -1.56 | [-1.88, -1.24] | 0.00 | INSUFFICIENT_DATA |
| IDX | 1h | REVERSAL | long | 30 | -0.00 | 10 | +0.32 | [-0.02, +0.57] | 1.84 | INSUFFICIENT_DATA |
| IDX | 1h | REVERSAL | short | 52 | -0.48 | 10 | +0.16 | [-0.45, +1.09] | 1.34 | INSUFFICIENT_DATA |
| IDX | 4h | TREND_BREAKOUT | long | 47 | -0.54 | 7 | -1.15 | [-1.33, -0.71] | 0.00 | INSUFFICIENT_DATA |
| IDX | 4h | TREND_BREAKOUT | short | 58 | -0.25 | 21 | -0.14 | [-1.01, +0.52] | 0.80 | NOT_VALIDATED |
| IDX | 4h | TREND_PULLBACK | long | 12 | -0.23 | 2 | +0.18 | [+0.18, +0.18] | ∞ | INSUFFICIENT_DATA |
| IDX | 4h | TREND_PULLBACK | short | 11 | -0.14 | 2 | -1.22 | [-1.26, -1.17] | 0.00 | INSUFFICIENT_DATA |
| IDX | 4h | SQUEEZE_BREAKOUT | long | 2 | -1.20 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 4h | SQUEEZE_BREAKOUT | short | 1 | -1.08 | 1 | -0.36 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| IDX | 4h | MOMENTUM | long | 2 | -1.11 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 4h | MOMENTUM | short | 1 | -0.87 | 2 | +0.17 | [-0.43, +0.77] | 1.78 | INSUFFICIENT_DATA |
| IDX | 4h | RANGE_REVERSION | short | 1 | -1.42 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 4h | SR_RETEST | long | 5 | -0.59 | 3 | -1.27 | [-1.33, -1.19] | 0.00 | INSUFFICIENT_DATA |
| IDX | 4h | SR_RETEST | short | 5 | -0.59 | 5 | -0.50 | [-1.48, +1.18] | 0.42 | INSUFFICIENT_DATA |
| IDX | 4h | REVERSAL | long | 10 | -0.60 | 1 | -1.19 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| IDX | 4h | REVERSAL | short | 13 | -0.41 | 6 | +1.00 | [-0.07, +2.49] | 5.20 | INSUFFICIENT_DATA |
| IDX | 1d | TREND_BREAKOUT | long | 121 | +0.09 | 35 | -0.45 | [-0.75, -0.10] | 0.32 | NOT_VALIDATED |
| IDX | 1d | TREND_BREAKOUT | short | 71 | -0.06 | 43 | -0.20 | [-0.51, +0.17] | 0.66 | NOT_VALIDATED |
| IDX | 1d | TREND_PULLBACK | long | 37 | -0.52 | 10 | -0.33 | [-0.98, +0.41] | 0.47 | INSUFFICIENT_DATA |
| IDX | 1d | TREND_PULLBACK | short | 22 | -0.58 | 12 | -0.53 | [-0.94, +0.18] | 0.28 | INSUFFICIENT_DATA |
| IDX | 1d | SQUEEZE_BREAKOUT | long | 3 | +0.16 | 2 | +0.70 | [-0.71, +2.12] | 2.96 | INSUFFICIENT_DATA |
| IDX | 1d | SQUEEZE_BREAKOUT | short | 2 | -0.50 | 1 | +0.68 | [–, –] | ∞ | INSUFFICIENT_DATA |
| IDX | 1d | MOMENTUM | long | 1 | -1.11 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1d | MOMENTUM | short | 1 | -1.42 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1d | RANGE_REVERSION | long | 1 | -2.48 | 1 | -1.07 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| IDX | 1d | RANGE_REVERSION | short | 5 | -0.63 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1d | SR_RETEST | long | 9 | -0.16 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1d | SR_RETEST | short | 5 | -0.81 | 9 | +0.78 | [-0.98, +2.63] | 2.21 | INSUFFICIENT_DATA |
| IDX | 1d | REVERSAL | long | 19 | +0.87 | 12 | -0.06 | [-0.67, +0.56] | 0.88 | INSUFFICIENT_DATA |
| IDX | 1d | REVERSAL | short | 32 | -0.18 | 16 | -0.01 | [-0.56, +0.70] | 0.97 | INSUFFICIENT_DATA |
| IDX | 1w | TREND_BREAKOUT | long | 22 | +0.14 | 12 | -0.24 | [-0.95, +0.48] | 0.67 | INSUFFICIENT_DATA |
| IDX | 1w | TREND_BREAKOUT | short | 16 | -0.49 | 12 | -0.86 | [-1.04, -0.67] | 0.02 | INSUFFICIENT_DATA |
| IDX | 1w | TREND_PULLBACK | long | 10 | +0.36 | 3 | -0.84 | [-1.08, -0.71] | 0.00 | INSUFFICIENT_DATA |
| IDX | 1w | TREND_PULLBACK | short | 3 | -0.37 | 3 | -0.46 | [-1.06, +0.73] | 0.35 | INSUFFICIENT_DATA |
| IDX | 1w | SQUEEZE_BREAKOUT | long | 0 | – | 1 | +0.08 | [–, –] | ∞ | INSUFFICIENT_DATA |
| IDX | 1w | SQUEEZE_BREAKOUT | short | 1 | -1.05 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1w | RANGE_REVERSION | short | 0 | – | 1 | -0.13 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| IDX | 1w | SR_RETEST | long | 8 | +0.10 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| IDX | 1w | SR_RETEST | short | 10 | -0.38 | 5 | -0.51 | [-1.10, +0.66] | 0.42 | INSUFFICIENT_DATA |
| IDX | 1w | REVERSAL | long | 13 | +1.42 | 6 | +0.25 | [-0.66, +1.23] | 1.51 | INSUFFICIENT_DATA |
| IDX | 1w | REVERSAL | short | 13 | +0.13 | 6 | -0.10 | [-0.76, +0.70] | 0.82 | INSUFFICIENT_DATA |
| US | 1h | TREND_BREAKOUT | long | 105 | +0.28 | 44 | -0.11 | [-0.63, +0.37] | 0.82 | NOT_VALIDATED |
| US | 1h | TREND_BREAKOUT | short | 75 | -0.24 | 32 | -0.40 | [-0.88, +0.04] | 0.46 | NOT_VALIDATED |
| US | 1h | TREND_PULLBACK | long | 47 | -0.06 | 10 | +0.14 | [-0.89, +1.08] | 1.29 | INSUFFICIENT_DATA |
| US | 1h | TREND_PULLBACK | short | 36 | -0.27 | 8 | -0.64 | [-1.15, +0.00] | 0.28 | INSUFFICIENT_DATA |
| US | 1h | SQUEEZE_BREAKOUT | long | 1 | +0.70 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 1h | MOMENTUM | long | 6 | +1.85 | 3 | +0.68 | [-0.05, +1.25] | 38.37 | INSUFFICIENT_DATA |
| US | 1h | MOMENTUM | short | 1 | -1.08 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 1h | RANGE_REVERSION | long | 8 | +0.42 | 2 | -1.11 | [-1.12, -1.11] | 0.00 | INSUFFICIENT_DATA |
| US | 1h | RANGE_REVERSION | short | 9 | +0.18 | 4 | -0.29 | [-1.27, +1.49] | 0.56 | INSUFFICIENT_DATA |
| US | 1h | SR_RETEST | long | 58 | -0.41 | 19 | -0.25 | [-0.98, +0.61] | 0.69 | INSUFFICIENT_DATA |
| US | 1h | SR_RETEST | short | 33 | -1.00 | 15 | -0.79 | [-1.22, -0.36] | 0.18 | INSUFFICIENT_DATA |
| US | 1h | REVERSAL | long | 19 | -0.28 | 11 | -0.09 | [-0.71, +0.48] | 0.86 | INSUFFICIENT_DATA |
| US | 1h | REVERSAL | short | 27 | -0.16 | 4 | +0.44 | [-0.71, +1.59] | 2.23 | INSUFFICIENT_DATA |
| US | 4h | TREND_BREAKOUT | long | 31 | +0.20 | 5 | +0.60 | [-1.71, +8.06] | 1.59 | INSUFFICIENT_DATA |
| US | 4h | TREND_BREAKOUT | short | 11 | -0.04 | 6 | -0.77 | [-0.97, -0.54] | 0.00 | INSUFFICIENT_DATA |
| US | 4h | TREND_PULLBACK | long | 11 | +0.43 | 6 | -0.63 | [-0.97, +0.18] | 0.20 | INSUFFICIENT_DATA |
| US | 4h | TREND_PULLBACK | short | 9 | -0.36 | 1 | +0.23 | [–, –] | ∞ | INSUFFICIENT_DATA |
| US | 4h | SQUEEZE_BREAKOUT | long | 2 | -0.74 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 4h | MOMENTUM | long | 2 | -0.63 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 4h | MOMENTUM | short | 1 | -0.88 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 4h | RANGE_REVERSION | long | 3 | -0.16 | 1 | -1.10 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| US | 4h | RANGE_REVERSION | short | 6 | -0.38 | 1 | -0.30 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| US | 4h | SR_RETEST | long | 14 | +0.35 | 7 | -0.17 | [-1.33, +1.23] | 0.81 | INSUFFICIENT_DATA |
| US | 4h | SR_RETEST | short | 5 | +0.15 | 5 | -0.83 | [-1.05, -0.58] | 0.02 | INSUFFICIENT_DATA |
| US | 4h | REVERSAL | long | 6 | -0.06 | 3 | +0.76 | [+0.12, +1.87] | 47.73 | INSUFFICIENT_DATA |
| US | 4h | REVERSAL | short | 4 | -0.12 | 2 | -0.14 | [-0.51, +0.24] | 0.47 | INSUFFICIENT_DATA |
| US | 1d | TREND_BREAKOUT | long | 148 | +0.64 | 56 | +0.26 | [-0.31, +0.93] | 1.55 | PROMISING |
| US | 1d | TREND_BREAKOUT | short | 48 | -0.47 | 21 | -0.33 | [-0.72, +0.21] | 0.47 | NOT_VALIDATED |
| US | 1d | TREND_PULLBACK | long | 40 | +0.18 | 11 | +0.52 | [-0.16, +1.39] | 3.22 | INSUFFICIENT_DATA |
| US | 1d | TREND_PULLBACK | short | 14 | -0.64 | 11 | +0.10 | [-0.74, +1.65] | 1.17 | INSUFFICIENT_DATA |
| US | 1d | SQUEEZE_BREAKOUT | long | 3 | -0.14 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 1d | SQUEEZE_BREAKOUT | short | 3 | -0.92 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 1d | MOMENTUM | long | 1 | -0.88 | 1 | +0.22 | [–, –] | ∞ | INSUFFICIENT_DATA |
| US | 1d | MOMENTUM | short | 2 | +0.30 | 1 | -0.64 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| US | 1d | RANGE_REVERSION | long | 4 | +0.61 | 3 | -1.06 | [-1.09, -1.02] | 0.00 | INSUFFICIENT_DATA |
| US | 1d | RANGE_REVERSION | short | 9 | +0.25 | 7 | +0.40 | [-0.50, +1.44] | 2.12 | INSUFFICIENT_DATA |
| US | 1d | SR_RETEST | long | 38 | +1.20 | 13 | +1.61 | [-0.93, +4.94] | 3.09 | INSUFFICIENT_DATA |
| US | 1d | SR_RETEST | short | 11 | +0.40 | 5 | -0.69 | [-1.04, -0.18] | 0.06 | INSUFFICIENT_DATA |
| US | 1d | REVERSAL | long | 29 | +0.15 | 5 | +0.70 | [-0.38, +1.78] | 4.08 | INSUFFICIENT_DATA |
| US | 1d | REVERSAL | short | 45 | -0.36 | 7 | -0.77 | [-1.04, -0.23] | 0.13 | INSUFFICIENT_DATA |
| US | 1w | TREND_BREAKOUT | long | 28 | +0.50 | 9 | +1.07 | [-0.20, +3.02] | 3.57 | INSUFFICIENT_DATA |
| US | 1w | TREND_BREAKOUT | short | 7 | -0.63 | 3 | -0.57 | [-1.00, -0.35] | 0.01 | INSUFFICIENT_DATA |
| US | 1w | TREND_PULLBACK | long | 22 | +1.32 | 9 | -0.09 | [-0.62, +0.54] | 0.80 | INSUFFICIENT_DATA |
| US | 1w | TREND_PULLBACK | short | 0 | – | 1 | -1.01 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| US | 1w | SQUEEZE_BREAKOUT | long | 0 | – | 1 | +8.65 | [–, –] | ∞ | INSUFFICIENT_DATA |
| US | 1w | MOMENTUM | long | 1 | -1.02 | 0 | – | [–, –] | – | INSUFFICIENT_DATA |
| US | 1w | RANGE_REVERSION | long | 1 | -1.03 | 1 | -1.02 | [–, –] | 0.00 | INSUFFICIENT_DATA |
| US | 1w | RANGE_REVERSION | short | 1 | -1.02 | 2 | -1.03 | [-1.03, -1.02] | 0.00 | INSUFFICIENT_DATA |
| US | 1w | SR_RETEST | long | 19 | +2.40 | 9 | -0.82 | [-1.02, -0.56] | 0.01 | INSUFFICIENT_DATA |
| US | 1w | SR_RETEST | short | 4 | -0.97 | 4 | +0.15 | [-1.01, +1.98] | 1.26 | INSUFFICIENT_DATA |
| US | 1w | REVERSAL | long | 8 | +1.06 | 6 | +0.17 | [-0.91, +1.33] | 1.30 | INSUFFICIENT_DATA |
| US | 1w | REVERSAL | short | 18 | -0.38 | 10 | -0.53 | [-0.94, +0.11] | 0.28 | INSUFFICIENT_DATA |

## 3. Metrik lengkap engine v2 (semua strategi, long) per timeframe — periode test

| Pasar | TF | Sinyal | Sinyal/aset/bln | Trade | Expired | Invalid | Win | Loss | Avg win R | Avg loss R | PF | Exp net | Exp gross | t | Max DD | Sharpe | Sortino | Hold (candle) | Rugi beruntun | MFE R | MAE R |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CRYPTO | 1m | 31 | 7.32 | 31 | 0 | 0 | 22.6% | 77.4% | +0.92 | -0.89 | 0.30 | -0.48 | -0.19 | -2.98 | 15.2% | – | – | 32.9 | 13 | 0.92 | 0.65 |
| CRYPTO | 5m | 563 | 10.76 | 563 | 0 | 0 | 29.8% | 70.2% | +1.26 | -0.96 | 0.56 | -0.30 | -0.02 | -5.40 | 83.6% | -4.04 | -2.68 | 34.2 | 18 | 1.22 | 0.66 |
| CRYPTO | 15m | 2646 | 11.31 | 2645 | 0 | 0 | 30.8% | 69.2% | +1.57 | -0.95 | 0.74 | -0.17 | +0.04 | -5.71 | 99.5% | -2.49 | -2.22 | 33.2 | 31 | 1.43 | 0.68 |
| CRYPTO | 30m | 1717 | 7.34 | 1717 | 0 | 0 | 30.8% | 69.2% | +1.77 | -0.94 | 0.83 | -0.11 | +0.08 | -2.56 | 92.8% | -0.60 | -0.91 | 31.4 | 24 | 1.55 | 0.69 |
| CRYPTO | 1h | 827 | 3.54 | 826 | 0 | 0 | 31.8% | 68.2% | +1.87 | -0.93 | 0.94 | -0.03 | +0.11 | -0.53 | 75.3% | 0.02 | 0.04 | 29.8 | 20 | 1.64 | 0.70 |
| CRYPTO | 4h | 198 | 0.85 | 198 | 0 | 0 | 33.3% | 66.7% | +2.11 | -0.89 | 1.19 | +0.11 | +0.19 | 0.77 | 35.9% | 0.39 | 1.18 | 28.5 | 20 | 1.81 | 0.71 |
| CRYPTO | 1d | 33 | 0.14 | 33 | 0 | 0 | 33.3% | 66.7% | +2.38 | -0.83 | 1.43 | +0.24 | +0.27 | 0.73 | 6.6% | 0.49 | 1.24 | 32.4 | 5 | 1.89 | 0.69 |
| CRYPTO | 1w | 1 | 0.00 | 1 | 0 | 0 | 100.0% | 0.0% | +0.02 | – | ∞ | +0.02 | +0.04 | – | 0.0% | – | – | 26.0 | 0 | 2.79 | 0.60 |
| IDX | 1h | 51 | 0.45 | 47 | 1 | 2 | 36.2% | 63.8% | +1.01 | -1.19 | 0.48 | -0.40 | -0.14 | -2.23 | 18.1% | -2.57 | -2.21 | 36.7 | 7 | 1.15 | 0.72 |
| IDX | 4h | 14 | 0.12 | 13 | 1 | 0 | 15.4% | 84.6% | +0.18 | -1.19 | 0.03 | -0.98 | -0.75 | -6.03 | 12.0% | -2.58 | -2.15 | 16.3 | 7 | 0.76 | 0.90 |
| IDX | 1d | 63 | 0.09 | 60 | 1 | 2 | 25.0% | 75.0% | +1.19 | -0.83 | 0.48 | -0.32 | -0.20 | -2.47 | 17.8% | -1.05 | -1.21 | 34.6 | 9 | 1.31 | 0.77 |
| IDX | 1w | 23 | 0.03 | 22 | 0 | 0 | 31.8% | 68.2% | +1.50 | -0.96 | 0.73 | -0.18 | -0.12 | -0.59 | 6.8% | -0.32 | -0.43 | 26.0 | 7 | 1.40 | 0.75 |
| US | 1h | 94 | 0.82 | 89 | 3 | 2 | 36.0% | 64.0% | +1.47 | -0.99 | 0.83 | -0.10 | -0.04 | -0.60 | 18.8% | -0.55 | -0.82 | 26.2 | 8 | 1.57 | 0.76 |
| US | 4h | 30 | 0.26 | 22 | 5 | 3 | 22.7% | 77.3% | +3.32 | -1.02 | 0.95 | -0.04 | +0.01 | -0.07 | 11.1% | -0.11 | -0.18 | 19.4 | 9 | 1.65 | 0.90 |
| US | 1d | 103 | 0.14 | 89 | 6 | 6 | 42.7% | 57.3% | +2.25 | -0.86 | 1.96 | +0.47 | +0.50 | 1.55 | 9.5% | 0.58 | 3.22 | 35.3 | 11 | 2.19 | 0.65 |
| US | 1w | 38 | 0.05 | 35 | 0 | 0 | 34.3% | 65.7% | +2.48 | -0.86 | 1.51 | +0.29 | +0.30 | 0.77 | 4.9% | 0.39 | 1.11 | 23.7 | 6 | 2.22 | 0.68 |

## 4. Rincian per strategi, rezim, klasifikasi, kekuatan, arah (crypto 1H/4H/1D, test)


### Per strategi

| strategi | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MOMENTUM long | 6 | 50.0% | -0.12 | [-0.95, +0.89] | 0.79 | 3.3% | -0.8% | -0.19 |
| MOMENTUM short | 20 | 15.0% | -0.30 | [-0.66, +0.09] | 0.53 | 8.4% | -5.9% | -1.03 |
| RANGE_REVERSION long | 21 | 33.3% | -0.33 | [-0.80, +0.21] | 0.53 | 8.3% | -6.8% | -0.89 |
| RANGE_REVERSION short | 25 | 32.0% | -0.28 | [-0.80, +0.21] | 0.57 | 8.3% | -7.0% | -0.77 |
| REVERSAL long | 290 | 37.2% | -0.13 | [-0.30, +0.03] | 0.79 | 38.0% | -32.4% | -1.11 |
| REVERSAL short | 270 | 37.0% | -0.11 | [-0.31, +0.10] | 0.79 | 46.0% | -27.7% | -0.70 |
| SQUEEZE_BREAKOUT long | 43 | 23.3% | -0.27 | [-0.59, +0.08] | 0.60 | 12.8% | -11.2% | -1.19 |
| SQUEEZE_BREAKOUT short | 39 | 33.3% | -0.13 | [-0.51, +0.34] | 0.74 | 11.8% | -5.4% | -0.45 |
| SR_RETEST long | 69 | 21.7% | -0.48 | [-0.77, -0.01] | 0.42 | 30.3% | -28.7% | -1.59 |
| SR_RETEST short | 137 | 24.1% | +0.03 | [-0.45, +0.69] | 1.04 | 31.8% | -0.5% | 0.11 |
| TREND_BREAKOUT long | 534 | 31.8% | +0.15 | [-0.19, +0.51] | 1.26 | 56.5% | +101.4% | 0.76 |
| TREND_BREAKOUT short | 674 | 34.9% | +0.03 | [-0.24, +0.30] | 1.06 | 46.0% | +13.0% | 0.38 |
| TREND_PULLBACK long | 94 | 28.7% | +0.08 | [-0.36, +0.50] | 1.12 | 18.2% | +5.3% | 0.25 |
| TREND_PULLBACK short | 263 | 31.2% | +0.11 | [-0.26, +0.58] | 1.18 | 36.9% | +23.4% | 0.42 |

### Per rezim

| rezim | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DOWNTREND | 570 | 33.2% | -0.08 | [-0.24, +0.09] | 0.85 | 57.5% | -40.3% | -0.55 |
| SIDEWAYS | 577 | 36.6% | -0.06 | [-0.20, +0.08] | 0.89 | 60.0% | -35.2% | -0.63 |
| STRONG_DOWNTREND | 574 | 32.8% | +0.10 | [-0.24, +0.49] | 1.19 | 45.7% | +62.5% | 0.57 |
| STRONG_UPTREND | 273 | 31.9% | +0.12 | [-0.25, +0.45] | 1.19 | 33.5% | +28.9% | 0.52 |
| UPTREND | 491 | 28.3% | -0.01 | [-0.36, +0.39] | 0.99 | 64.2% | -14.0% | 0.20 |

### Per volatilitas

| volatilitas | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 637 | 32.3% | -0.01 | [-0.22, +0.19] | 0.98 | 54.4% | -14.1% | 0.09 |
| LOW | 304 | 31.6% | -0.05 | [-0.33, +0.27] | 0.92 | 49.1% | -17.7% | -0.14 |
| NORMAL | 1544 | 33.2% | +0.02 | [-0.13, +0.19] | 1.03 | 77.5% | -1.5% | 0.39 |

### Per klasifikasi

| klasifikasi | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BUY | 595 | 29.2% | -0.00 | [-0.31, +0.28] | 1.00 | 65.2% | -11.1% | 0.20 |
| NEUTRAL | 167 | 40.7% | -0.05 | [-0.27, +0.14] | 0.91 | 13.3% | -9.9% | -0.38 |
| SELL | 868 | 32.7% | +0.02 | [-0.25, +0.31] | 1.04 | 67.1% | +7.1% | 0.40 |
| STRONG_BUY | 41 | 31.7% | +0.05 | [-0.58, +0.70] | 1.09 | 9.5% | +1.5% | 0.14 |
| STRONG_SELL | 86 | 37.2% | -0.08 | [-0.37, +0.11] | 0.85 | 12.7% | -6.9% | -0.52 |
| WEAK_BUY | 323 | 35.3% | +0.03 | [-0.23, +0.31] | 1.04 | 31.9% | +1.7% | 0.17 |
| WEAK_SELL | 405 | 31.9% | -0.02 | [-0.26, +0.22] | 0.96 | 45.4% | -15.4% | -0.08 |

### Per kekuatan bukti

| kekuatan bukti | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 60–74 | 1009 | 32.8% | +0.06 | [-0.13, +0.28] | 1.10 | 67.9% | +51.7% | 0.59 |
| <60 | 960 | 34.7% | -0.04 | [-0.17, +0.09] | 0.93 | 60.8% | -42.6% | -0.48 |
| ≥75 | 516 | 29.1% | -0.03 | [-0.24, +0.17] | 0.95 | 57.8% | -19.9% | -0.10 |

### Per arah

| arah | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| long | 1057 | 32.2% | +0.00 | [-0.23, +0.24] | 1.00 | 78.5% | -16.2% | 0.30 |
| short (perp) | 1428 | 33.2% | +0.00 | [-0.21, +0.23] | 1.00 | 80.1% | -16.9% | 0.41 |

(Max DD & Sharpe di tabel ini dihitung untuk subset trade, sebagai pembanding relatif.)

## 5. Rincian per aset (v2, long, periode test)

| Pasar | TF | Aset | Trade | Win | Exp R | PF |
| --- | --- | --- | --- | --- | --- | --- |
| CRYPTO | 1h | ADA | 81 | 30.9% | -0.11 | 0.83 |
| CRYPTO | 1h | AVAX | 81 | 35.8% | +0.03 | 1.05 |
| CRYPTO | 1h | BNB | 93 | 30.1% | -0.17 | 0.74 |
| CRYPTO | 1h | BTC | 90 | 27.8% | -0.31 | 0.55 |
| CRYPTO | 1h | DOGE | 61 | 39.3% | +0.21 | 1.36 |
| CRYPTO | 1h | ETH | 77 | 32.5% | +0.32 | 1.56 |
| CRYPTO | 1h | LINK | 81 | 33.3% | +0.07 | 1.11 |
| CRYPTO | 1h | LTC | 85 | 28.2% | -0.24 | 0.64 |
| CRYPTO | 1h | SOL | 94 | 29.8% | -0.17 | 0.74 |
| CRYPTO | 1h | XRP | 83 | 33.7% | +0.18 | 1.30 |
| CRYPTO | 4h | ADA | 17 | 29.4% | -0.30 | 0.52 |
| CRYPTO | 4h | AVAX | 20 | 45.0% | +0.44 | 1.86 |
| CRYPTO | 4h | BNB | 26 | 30.8% | +0.60 | 1.93 |
| CRYPTO | 4h | BTC | 25 | 32.0% | -0.25 | 0.49 |
| CRYPTO | 4h | DOGE | 22 | 36.4% | +0.02 | 1.03 |
| CRYPTO | 4h | ETH | 20 | 25.0% | -0.00 | 0.99 |
| CRYPTO | 4h | LINK | 19 | 36.8% | -0.06 | 0.89 |
| CRYPTO | 4h | LTC | 14 | 28.6% | -0.17 | 0.77 |
| CRYPTO | 4h | SOL | 17 | 35.3% | +0.39 | 1.70 |
| CRYPTO | 4h | XRP | 18 | 33.3% | +0.31 | 1.47 |
| CRYPTO | 1d | ADA | 1 | 0.0% | -1.02 | 0.00 |
| CRYPTO | 1d | AVAX | 2 | 50.0% | +0.93 | 4.05 |
| CRYPTO | 1d | BNB | 4 | 50.0% | +1.76 | 5.51 |
| CRYPTO | 1d | BTC | 4 | 25.0% | +0.04 | 1.07 |
| CRYPTO | 1d | DOGE | 2 | 0.0% | -1.02 | 0.00 |
| CRYPTO | 1d | ETH | 4 | 50.0% | +1.00 | 3.90 |
| CRYPTO | 1d | LINK | 3 | 66.7% | +0.51 | 2.49 |
| CRYPTO | 1d | LTC | 3 | 0.0% | -0.71 | 0.00 |
| CRYPTO | 1d | SOL | 7 | 28.6% | -0.15 | 0.75 |
| CRYPTO | 1d | XRP | 3 | 33.3% | -0.16 | 0.74 |
| IDX | 1h | ADRO | 3 | 33.3% | -0.64 | 0.41 |
| IDX | 1h | ANTM | 5 | 60.0% | -0.19 | 0.62 |
| IDX | 1h | ASII | 4 | 25.0% | -0.32 | 0.64 |
| IDX | 1h | BBCA | 4 | 25.0% | -0.53 | 0.09 |
| IDX | 1h | BBRI | 4 | 0.0% | -0.74 | 0.00 |
| IDX | 1h | BMRI | 3 | 33.3% | -0.28 | 0.59 |
| IDX | 1h | ICBP | 4 | 50.0% | -0.16 | 0.74 |
| IDX | 1h | INDF | 5 | 40.0% | -0.64 | 0.27 |
| IDX | 1h | KLBF | 4 | 50.0% | -0.65 | 0.46 |
| IDX | 1h | PGAS | 3 | 66.7% | +0.52 | 2.21 |
| IDX | 1h | TLKM | 2 | 0.0% | -1.02 | 0.00 |
| IDX | 1h | UNVR | 6 | 33.3% | -0.28 | 0.59 |
| IDX | 4h | ADRO | 4 | 25.0% | -0.99 | 0.03 |
| IDX | 4h | ASII | 2 | 0.0% | -1.18 | 0.00 |
| IDX | 4h | BBRI | 1 | 100.0% | +0.23 | ∞ |
| IDX | 4h | INDF | 4 | 0.0% | -1.04 | 0.00 |
| IDX | 4h | KLBF | 1 | 0.0% | -1.19 | 0.00 |
| IDX | 4h | PGAS | 1 | 0.0% | -1.28 | 0.00 |
| IDX | 1d | ADRO | 5 | 20.0% | -0.22 | 0.68 |
| IDX | 1d | ANTM | 10 | 30.0% | -0.49 | 0.25 |
| IDX | 1d | ASII | 3 | 66.7% | +1.19 | 33.73 |
| IDX | 1d | BBCA | 6 | 16.7% | -0.62 | 0.01 |
| IDX | 1d | BBRI | 6 | 16.7% | -0.60 | 0.19 |
| IDX | 1d | BMRI | 5 | 40.0% | +0.25 | 1.76 |
| IDX | 1d | ICBP | 3 | 33.3% | -0.31 | 0.37 |
| IDX | 1d | INDF | 6 | 16.7% | -0.58 | 0.26 |
| IDX | 1d | KLBF | 2 | 50.0% | +0.16 | 1.59 |
| IDX | 1d | PGAS | 11 | 18.2% | -0.48 | 0.42 |
| IDX | 1d | TLKM | 3 | 0.0% | -0.47 | 0.00 |
| US | 1h | AAPL | 12 | 33.3% | -0.19 | 0.65 |
| US | 1h | AMZN | 6 | 50.0% | +0.10 | 1.16 |
| US | 1h | INTC | 6 | 33.3% | +1.09 | 2.25 |
| US | 1h | JPM | 6 | 33.3% | -0.34 | 0.31 |
| US | 1h | KO | 8 | 25.0% | -0.20 | 0.70 |
| US | 1h | MSFT | 6 | 50.0% | -0.09 | 0.83 |
| US | 1h | NVDA | 5 | 60.0% | +0.69 | 4.70 |
| US | 1h | PFE | 8 | 37.5% | -0.48 | 0.27 |
| US | 1h | SPY | 5 | 40.0% | -0.27 | 0.46 |
| US | 1h | TSLA | 9 | 22.2% | -0.41 | 0.44 |
| US | 1h | WMT | 8 | 12.5% | -0.99 | 0.17 |
| US | 1h | XOM | 10 | 50.0% | +0.34 | 1.76 |
| US | 4h | AAPL | 4 | 0.0% | -0.96 | 0.00 |
| US | 4h | INTC | 1 | 100.0% | +8.06 | ∞ |
| US | 4h | JPM | 2 | 0.0% | -1.37 | 0.00 |
| US | 4h | KO | 6 | 33.3% | -0.09 | 0.84 |
| US | 4h | MSFT | 2 | 0.0% | -1.09 | 0.00 |
| US | 4h | NVDA | 0 | – | – | – |
| US | 4h | PFE | 3 | 0.0% | -1.18 | 0.00 |
| US | 4h | SPY | 1 | 100.0% | +5.27 | ∞ |
| US | 4h | TSLA | 0 | – | – | – |
| US | 4h | WMT | 1 | 0.0% | -1.06 | 0.00 |
| US | 4h | XOM | 2 | 50.0% | -0.12 | 0.65 |
| US | 1d | AAPL | 10 | 40.0% | +0.05 | 1.06 |
| US | 1d | AMZN | 8 | 25.0% | -0.30 | 0.37 |
| US | 1d | INTC | 5 | 60.0% | +0.70 | 2.92 |
| US | 1d | JPM | 9 | 44.4% | +0.12 | 1.27 |
| US | 1d | KO | 7 | 28.6% | -0.18 | 0.76 |
| US | 1d | MSFT | 10 | 40.0% | -0.06 | 0.89 |
| US | 1d | NVDA | 5 | 80.0% | +6.11 | 61.15 |
| US | 1d | PFE | 3 | 0.0% | -0.24 | 0.00 |
| US | 1d | SPY | 7 | 71.4% | +1.31 | 7.71 |
| US | 1d | TSLA | 7 | 28.6% | -0.18 | 0.73 |
| US | 1d | WMT | 10 | 50.0% | +0.26 | 1.78 |
| US | 1d | XOM | 8 | 37.5% | +0.08 | 1.14 |

## 6. Strategi mentah (tanpa filter) vs dengan filter — train+validation

| Pasar | TF | Strategi | Trade mentah | Exp mentah | Trade filter | Exp filter | Δ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CRYPTO | 1m | TREND_BREAKOUT | 1113 | -3.21 | 4 | -0.14 | +3.06 |
| CRYPTO | 1m | TREND_PULLBACK | 1010 | -4.41 | 0 | – | – |
| CRYPTO | 1m | SQUEEZE_BREAKOUT | 149 | -2.39 | 0 | – | – |
| CRYPTO | 1m | MOMENTUM | 11 | -2.33 | 0 | – | – |
| CRYPTO | 1m | RANGE_REVERSION | 541 | -5.77 | 0 | – | – |
| CRYPTO | 1m | SR_RETEST | 1007 | -4.57 | 0 | – | – |
| CRYPTO | 1m | REVERSAL | 494 | -2.92 | 1 | +0.43 | +3.35 |
| CRYPTO | 5m | TREND_BREAKOUT | 1547 | -0.55 | 621 | -0.32 | +0.23 |
| CRYPTO | 5m | TREND_PULLBACK | 1068 | -0.71 | 74 | -0.28 | +0.43 |
| CRYPTO | 5m | SQUEEZE_BREAKOUT | 755 | -0.66 | 9 | -0.50 | +0.17 |
| CRYPTO | 5m | MOMENTUM | 9 | -0.76 | 6 | -1.16 | -0.40 |
| CRYPTO | 5m | RANGE_REVERSION | 788 | -1.66 | 3 | -0.46 | +1.19 |
| CRYPTO | 5m | SR_RETEST | 2235 | -1.04 | 10 | -0.84 | +0.19 |
| CRYPTO | 5m | REVERSAL | 959 | -0.74 | 148 | -0.35 | +0.39 |
| CRYPTO | 15m | TREND_BREAKOUT | 4359 | -0.14 | 4756 | -0.04 | +0.10 |
| CRYPTO | 15m | TREND_PULLBACK | 3203 | -0.29 | 843 | -0.27 | +0.03 |
| CRYPTO | 15m | SQUEEZE_BREAKOUT | 4432 | -0.25 | 170 | -0.10 | +0.15 |
| CRYPTO | 15m | MOMENTUM | 36 | -0.08 | 43 | +0.40 | +0.48 |
| CRYPTO | 15m | RANGE_REVERSION | 1734 | -0.67 | 60 | -0.47 | +0.20 |
| CRYPTO | 15m | SR_RETEST | 8797 | -0.45 | 408 | -0.17 | +0.28 |
| CRYPTO | 15m | REVERSAL | 4552 | -0.29 | 1503 | -0.16 | +0.13 |
| CRYPTO | 30m | TREND_BREAKOUT | 2166 | +0.01 | 2803 | +0.04 | +0.03 |
| CRYPTO | 30m | TREND_PULLBACK | 1658 | -0.21 | 540 | -0.16 | +0.05 |
| CRYPTO | 30m | SQUEEZE_BREAKOUT | 2390 | -0.17 | 127 | -0.03 | +0.14 |
| CRYPTO | 30m | MOMENTUM | 23 | -0.20 | 33 | -0.51 | -0.31 |
| CRYPTO | 30m | RANGE_REVERSION | 779 | -0.44 | 45 | -0.21 | +0.23 |
| CRYPTO | 30m | SR_RETEST | 4005 | -0.31 | 271 | -0.29 | +0.02 |
| CRYPTO | 30m | REVERSAL | 2457 | -0.19 | 889 | -0.10 | +0.09 |
| CRYPTO | 1h | TREND_BREAKOUT | 1148 | +0.11 | 1281 | +0.13 | +0.01 |
| CRYPTO | 1h | TREND_PULLBACK | 814 | +0.03 | 250 | -0.18 | -0.21 |
| CRYPTO | 1h | SQUEEZE_BREAKOUT | 1221 | -0.01 | 82 | +0.19 | +0.20 |
| CRYPTO | 1h | MOMENTUM | 3 | -0.87 | 15 | -0.46 | +0.40 |
| CRYPTO | 1h | RANGE_REVERSION | 325 | -0.49 | 29 | -0.26 | +0.23 |
| CRYPTO | 1h | SR_RETEST | 1888 | -0.27 | 197 | -0.28 | -0.01 |
| CRYPTO | 1h | REVERSAL | 1273 | -0.11 | 483 | -0.12 | -0.01 |
| CRYPTO | 4h | TREND_BREAKOUT | 279 | +0.87 | 343 | +1.15 | +0.28 |
| CRYPTO | 4h | TREND_PULLBACK | 227 | +0.84 | 57 | +0.93 | +0.09 |
| CRYPTO | 4h | SQUEEZE_BREAKOUT | 275 | +0.18 | 29 | +0.23 | +0.05 |
| CRYPTO | 4h | MOMENTUM | 2 | -0.52 | 5 | +0.26 | +0.78 |
| CRYPTO | 4h | RANGE_REVERSION | 98 | -0.26 | 14 | -0.12 | +0.14 |
| CRYPTO | 4h | SR_RETEST | 458 | +0.29 | 56 | -0.23 | -0.52 |
| CRYPTO | 4h | REVERSAL | 316 | +0.02 | 128 | +0.03 | +0.01 |
| CRYPTO | 1d | TREND_BREAKOUT | 56 | +2.21 | 100 | +1.60 | -0.60 |
| CRYPTO | 1d | TREND_PULLBACK | 57 | +0.61 | 13 | -0.77 | -1.38 |
| CRYPTO | 1d | SQUEEZE_BREAKOUT | 51 | +2.15 | 6 | +5.98 | +3.82 |
| CRYPTO | 1d | MOMENTUM | 3 | +0.27 | 1 | -0.60 | -0.87 |
| CRYPTO | 1d | RANGE_REVERSION | 16 | -0.85 | 0 | – | – |
| CRYPTO | 1d | SR_RETEST | 108 | +1.69 | 12 | +0.50 | -1.19 |
| CRYPTO | 1d | REVERSAL | 61 | +0.12 | 19 | +0.48 | +0.37 |
| CRYPTO | 1w | TREND_BREAKOUT | 12 | +0.62 | 13 | +1.36 | +0.74 |
| CRYPTO | 1w | TREND_PULLBACK | 10 | +6.57 | 5 | +5.50 | -1.06 |
| CRYPTO | 1w | SQUEEZE_BREAKOUT | 8 | +0.70 | 2 | -0.39 | -1.09 |
| CRYPTO | 1w | SR_RETEST | 15 | +3.06 | 2 | +2.93 | -0.14 |
| CRYPTO | 1w | REVERSAL | 17 | +0.81 | 5 | +0.39 | -0.42 |
| IDX | 1h | TREND_BREAKOUT | 104 | -0.21 | 91 | -0.38 | -0.17 |
| IDX | 1h | TREND_PULLBACK | 125 | -0.35 | 18 | -0.44 | -0.09 |
| IDX | 1h | SQUEEZE_BREAKOUT | 49 | -0.26 | 2 | -1.35 | -1.09 |
| IDX | 1h | MOMENTUM | 2 | -0.99 | 6 | -0.95 | +0.04 |
| IDX | 1h | RANGE_REVERSION | 34 | -1.53 | 0 | – | – |
| IDX | 1h | SR_RETEST | 130 | -0.62 | 2 | +5.44 | +6.06 |
| IDX | 1h | REVERSAL | 87 | -0.30 | 30 | -0.00 | +0.30 |
| IDX | 4h | TREND_BREAKOUT | 38 | -0.02 | 47 | -0.54 | -0.52 |
| IDX | 4h | TREND_PULLBACK | 53 | -0.44 | 12 | -0.23 | +0.20 |
| IDX | 4h | SQUEEZE_BREAKOUT | 27 | -0.22 | 2 | -1.20 | -0.98 |
| IDX | 4h | MOMENTUM | 0 | – | 2 | -1.11 | – |
| IDX | 4h | RANGE_REVERSION | 21 | -0.59 | 0 | – | – |
| IDX | 4h | SR_RETEST | 66 | -0.48 | 5 | -0.59 | -0.11 |
| IDX | 4h | REVERSAL | 42 | -0.31 | 10 | -0.60 | -0.28 |
| IDX | 1d | TREND_BREAKOUT | 101 | +0.22 | 121 | +0.09 | -0.12 |
| IDX | 1d | TREND_PULLBACK | 88 | -0.59 | 37 | -0.52 | +0.07 |
| IDX | 1d | SQUEEZE_BREAKOUT | 81 | +0.10 | 3 | +0.16 | +0.06 |
| IDX | 1d | MOMENTUM | 1 | -0.30 | 1 | -1.11 | -0.81 |
| IDX | 1d | RANGE_REVERSION | 34 | -0.19 | 1 | -2.48 | -2.28 |
| IDX | 1d | SR_RETEST | 87 | +0.07 | 9 | -0.16 | -0.23 |
| IDX | 1d | REVERSAL | 81 | +0.20 | 19 | +0.87 | +0.66 |
| IDX | 1w | TREND_BREAKOUT | 14 | +0.21 | 22 | +0.14 | -0.07 |
| IDX | 1w | TREND_PULLBACK | 21 | +0.04 | 10 | +0.36 | +0.33 |
| IDX | 1w | SQUEEZE_BREAKOUT | 9 | +0.39 | 0 | – | – |
| IDX | 1w | RANGE_REVERSION | 5 | -0.19 | 0 | – | – |
| IDX | 1w | SR_RETEST | 36 | +0.35 | 8 | +0.10 | -0.26 |
| IDX | 1w | REVERSAL | 32 | +0.42 | 13 | +1.42 | +1.00 |
| US | 1h | TREND_BREAKOUT | 147 | +0.10 | 105 | +0.28 | +0.18 |
| US | 1h | TREND_PULLBACK | 137 | +0.28 | 47 | -0.06 | -0.34 |
| US | 1h | SQUEEZE_BREAKOUT | 46 | -0.15 | 1 | +0.70 | +0.85 |
| US | 1h | MOMENTUM | 1 | -1.06 | 6 | +1.85 | +2.91 |
| US | 1h | RANGE_REVERSION | 58 | -0.13 | 8 | +0.42 | +0.55 |
| US | 1h | SR_RETEST | 221 | +0.17 | 58 | -0.41 | -0.58 |
| US | 1h | REVERSAL | 145 | -0.00 | 19 | -0.28 | -0.28 |
| US | 4h | TREND_BREAKOUT | 54 | +0.22 | 31 | +0.20 | -0.02 |
| US | 4h | TREND_PULLBACK | 58 | +0.09 | 11 | +0.43 | +0.34 |
| US | 4h | SQUEEZE_BREAKOUT | 19 | -0.27 | 2 | -0.74 | -0.47 |
| US | 4h | MOMENTUM | 0 | – | 2 | -0.63 | – |
| US | 4h | RANGE_REVERSION | 19 | +0.02 | 3 | -0.16 | -0.18 |
| US | 4h | SR_RETEST | 68 | -0.04 | 14 | +0.35 | +0.39 |
| US | 4h | REVERSAL | 34 | +0.03 | 6 | -0.06 | -0.09 |
| US | 1d | TREND_BREAKOUT | 106 | +0.61 | 148 | +0.64 | +0.03 |
| US | 1d | TREND_PULLBACK | 105 | +0.29 | 40 | +0.18 | -0.11 |
| US | 1d | SQUEEZE_BREAKOUT | 37 | +0.55 | 3 | -0.14 | -0.68 |
| US | 1d | MOMENTUM | 1 | -1.04 | 1 | -0.88 | +0.16 |
| US | 1d | RANGE_REVERSION | 50 | +0.09 | 4 | +0.61 | +0.52 |
| US | 1d | SR_RETEST | 200 | +0.63 | 38 | +1.20 | +0.57 |
| US | 1d | REVERSAL | 69 | +0.02 | 29 | +0.15 | +0.13 |
| US | 1w | TREND_BREAKOUT | 15 | +0.53 | 28 | +0.50 | -0.03 |
| US | 1w | TREND_PULLBACK | 34 | +1.43 | 22 | +1.32 | -0.11 |
| US | 1w | SQUEEZE_BREAKOUT | 3 | +0.85 | 0 | – | – |
| US | 1w | MOMENTUM | 0 | – | 1 | -1.02 | – |
| US | 1w | RANGE_REVERSION | 2 | -0.32 | 1 | -1.03 | -0.71 |
| US | 1w | SR_RETEST | 48 | +1.95 | 19 | +2.40 | +0.45 |
| US | 1w | REVERSAL | 18 | +0.52 | 8 | +1.06 | +0.54 |

## 7. Ablasi filter (crypto 1H/4H/1D, long, train+validation)

Tiap baris = engine Balanced dengan SATU filter dimatikan. Δ positif = filter itu MERUGIKAN di data latih.
| TF | Varian | Trade | Exp R | Δ vs semua filter | Max DD |
| --- | --- | --- | --- | --- | --- |
| 1h | (semua filter) | 2337 | +0.00 |  | 94.4% |
| 1h | tanpa liquidity | 2367 | +0.00 | +0.00 | 94.4% |
| 1h | tanpa abnormal | 2362 | -0.00 | -0.00 | 94.8% |
| 1h | tanpa volatility | 2377 | +0.01 | +0.01 | 94.9% |
| 1h | tanpa chop | 2584 | -0.01 | -0.02 | 95.7% |
| 1h | tanpa htf_conflict | 2761 | -0.01 | -0.01 | 96.2% |
| 1h | tanpa score | 2368 | +0.00 | -0.00 | 94.8% |
| 1h | tanpa momentum | 2337 | +0.00 | +0.00 | 94.4% |
| 1h | tanpa overextended | 2337 | +0.00 | +0.00 | 94.4% |
| 1h | tanpa volume | 2337 | +0.00 | +0.00 | 94.4% |
| 1h | tanpa fake_breakout | 2356 | +0.01 | +0.01 | 94.4% |
| 1h | tanpa room | 4357 | -0.05 | -0.05 | 99.5% |
| 1h | tanpa cost | 2404 | -0.01 | -0.01 | 95.9% |
| 1h | tanpa cooldown | 2341 | +0.01 | +0.00 | 94.0% |
| 1h | tanpa flip | 2337 | +0.00 | +0.00 | 94.4% |
| 4h | (semua filter) | 632 | +0.70 |  | 32.2% |
| 4h | tanpa liquidity | 638 | +0.71 | +0.01 | 32.2% |
| 4h | tanpa abnormal | 641 | +0.70 | -0.01 | 31.0% |
| 4h | tanpa volatility | 637 | +0.73 | +0.03 | 34.6% |
| 4h | tanpa chop | 693 | +0.65 | -0.05 | 46.0% |
| 4h | tanpa htf_conflict | 700 | +0.72 | +0.01 | 33.6% |
| 4h | tanpa score | 635 | +0.70 | -0.01 | 33.6% |
| 4h | tanpa momentum | 632 | +0.70 | +0.00 | 32.2% |
| 4h | tanpa overextended | 632 | +0.70 | +0.00 | 32.2% |
| 4h | tanpa volume | 632 | +0.70 | +0.00 | 32.2% |
| 4h | tanpa fake_breakout | 646 | +0.68 | -0.02 | 33.2% |
| 4h | tanpa room | 1212 | +0.39 | -0.31 | 59.5% |
| 4h | tanpa cost | 632 | +0.70 | +0.00 | 32.2% |
| 4h | tanpa cooldown | 632 | +0.70 | +0.00 | 32.2% |
| 4h | tanpa flip | 632 | +0.70 | +0.00 | 32.2% |
| 1d | (semua filter) | 151 | +1.33 |  | 14.3% |
| 1d | tanpa liquidity | 154 | +1.33 | -0.00 | 14.3% |
| 1d | tanpa abnormal | 156 | +1.49 | +0.16 | 16.6% |
| 1d | tanpa volatility | 151 | +1.33 | +0.00 | 14.3% |
| 1d | tanpa chop | 168 | +1.27 | -0.06 | 15.0% |
| 1d | tanpa htf_conflict | 153 | +1.30 | -0.03 | 15.2% |
| 1d | tanpa score | 153 | +1.30 | -0.03 | 15.2% |
| 1d | tanpa momentum | 152 | +1.35 | +0.02 | 12.6% |
| 1d | tanpa overextended | 151 | +1.33 | +0.00 | 14.3% |
| 1d | tanpa volume | 151 | +1.33 | +0.00 | 14.3% |
| 1d | tanpa fake_breakout | 152 | +1.34 | +0.01 | 15.2% |
| 1d | tanpa room | 284 | +1.06 | -0.27 | 29.9% |
| 1d | tanpa cost | 151 | +1.33 | +0.00 | 14.3% |
| 1d | tanpa cooldown | 151 | +1.33 | +0.00 | 14.3% |
| 1d | tanpa flip | 151 | +1.33 | +0.00 | 14.3% |

## 8. Sensitivitas parameter & walk-forward (crypto, long, semua strategi)

Grid: trailing stop strategi tren {3,4,5,6} ATR × skor arah minimal {50,60,70}. Tabel sensitivitas = train saja.

### Sensitivitas 4h (train)

| Trail ATR | Skor min | Trade | Exp R | PF | Max DD |
| --- | --- | --- | --- | --- | --- |
| 3 | 50 | 564 | +0.17 | 1.41 | 27.4% |
| 3 | 60 | 562 | +0.17 | 1.40 | 26.3% |
| 3 | 70 | 533 | +0.13 | 1.32 | 25.6% |
| 4 | 50 | 451 | +0.57 | 2.19 | 32.1% |
| 4 | 60 | 449 | +0.58 | 2.21 | 30.8% |
| 4 | 70 | 424 | +0.61 | 2.30 | 28.4% |
| 5 | 50 | 404 | +0.80 | 2.48 | 26.5% |
| 5 | 60 | 402 | +0.81 | 2.51 | 24.7% |
| 5 | 70 | 379 | +0.86 | 2.64 | 23.4% |
| 6 | 50 | 386 | +0.78 | 2.36 | 23.5% |
| 6 | 60 | 385 | +0.76 | 2.35 | 26.7% |
| 6 | 70 | 364 | +0.77 | 2.38 | 24.0% |

### Walk-forward 4h

| Uji mulai | Uji selesai | Parameter terpilih | Exp latih | Trade uji | Exp uji |
| --- | --- | --- | --- | --- | --- |
| 2022-01 | 2022-07 | 5 / 70 | +1.32 | 36 | -0.34 |
| 2022-07 | 2023-01 | 5 / 70 | +1.22 | 28 | +0.30 |
| 2023-01 | 2023-07 | 5 / 70 | +1.22 | 61 | -0.09 |
| 2023-07 | 2024-01 | 6 / 50 | +0.42 | 67 | +0.64 |
| 2024-01 | 2024-07 | 6 / 50 | +0.26 | 69 | +0.26 |
| 2024-07 | 2025-01 | 6 / 50 | +0.37 | 65 | +2.15 |
| 2025-01 | 2025-07 | 6 / 70 | +0.83 | 67 | -0.60 |
| 2025-07 | 2026-01 | 6 / 70 | +0.66 | 54 | +0.76 |
| 2026-01 | 2026-07 | 6 / 70 | +0.66 | 26 | -0.29 |

Gabungan out-of-sample walk-forward 4h: 473 trade, expectancy +0.39R, CI [-0.15, +1.12], PF 1.63, max DD 34.0%.

### Sensitivitas 1d (train)

| Trail ATR | Skor min | Trade | Exp R | PF | Max DD |
| --- | --- | --- | --- | --- | --- |
| 3 | 50 | 149 | +0.50 | 2.26 | 9.2% |
| 3 | 60 | 147 | +0.52 | 2.30 | 9.3% |
| 3 | 70 | 136 | +0.56 | 2.49 | 10.9% |
| 4 | 50 | 125 | +0.94 | 2.98 | 11.4% |
| 4 | 60 | 124 | +0.95 | 2.99 | 11.4% |
| 4 | 70 | 113 | +1.05 | 3.35 | 11.9% |
| 5 | 50 | 110 | +1.09 | 3.05 | 12.4% |
| 5 | 60 | 110 | +1.08 | 3.01 | 12.4% |
| 5 | 70 | 100 | +1.22 | 3.37 | 12.9% |
| 6 | 50 | 94 | +2.40 | 5.03 | 10.4% |
| 6 | 60 | 94 | +2.39 | 4.95 | 10.4% |
| 6 | 70 | 85 | +2.68 | 5.57 | 10.2% |

### Walk-forward 1d

| Uji mulai | Uji selesai | Parameter terpilih | Exp latih | Trade uji | Exp uji |
| --- | --- | --- | --- | --- | --- |
| 2022-01 | 2022-07 | 6 / 70 | +4.88 | 2 | -1.03 |
| 2022-07 | 2023-01 | 6 / 70 | +5.98 | 4 | -0.38 |
| 2023-01 | 2023-07 | 6 / 70 | +1.05 | 13 | -0.51 |
| 2023-07 | 2024-01 | 3 / 60 | -0.01 | 22 | +0.94 |
| 2024-01 | 2024-07 | 6 / 70 | +1.57 | 4 | -0.45 |
| 2024-07 | 2025-01 | 6 / 70 | +1.49 | 16 | +1.83 |
| 2025-01 | 2025-07 | 6 / 70 | +1.76 | 7 | -0.31 |
| 2025-07 | 2026-01 | 6 / 60 | +2.12 | 11 | +0.53 |
| 2026-01 | 2026-07 | 5 / 70 | +0.97 | 8 | -0.53 |

Gabungan out-of-sample walk-forward 1d: 87 trade, expectancy +0.43R, CI [-0.17, +1.06], PF 1.83, max DD 11.9%.

## 9. Uji ketahanan: keterlambatan eksekusi & biaya 2× (v2, long, test)

| Pasar | TF | Varian | Trade | Win | Exp. R (net) | CI 95% | PF | Max DD | Return* | Sharpe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CRYPTO | 1h | v2 | 826 | 31.8% | -0.03 | [-0.25, +0.20] | 0.94 | 75.3% | -34.9% | 0.02 |
| CRYPTO | 1h | v2-delay1 | 686 | 31.3% | -0.02 | [-0.25, +0.22] | 0.96 | 70.2% | -25.0% | 0.05 |
| CRYPTO | 1h | v2-cost2x | 633 | 28.8% | -0.17 | [-0.39, +0.07] | 0.75 | 75.8% | -68.0% | -0.82 |
| CRYPTO | 4h | v2 | 198 | 33.3% | +0.11 | [-0.32, +0.60] | 1.19 | 35.9% | +19.7% | 0.39 |
| CRYPTO | 4h | v2-delay1 | 170 | 31.8% | +0.08 | [-0.37, +0.56] | 1.13 | 32.3% | +10.4% | 0.29 |
| CRYPTO | 4h | v2-cost2x | 194 | 30.9% | -0.01 | [-0.44, +0.48] | 0.98 | 39.0% | -5.8% | 0.07 |
| CRYPTO | 1d | v2 | 33 | 33.3% | +0.24 | [-0.49, +0.87] | 1.43 | 6.6% | +7.6% | 0.49 |
| CRYPTO | 1d | v2-delay1 | 29 | 24.1% | -0.04 | [-0.62, +0.61] | 0.94 | 8.3% | -1.4% | -0.09 |
| CRYPTO | 1d | v2-cost2x | 33 | 33.3% | +0.21 | [-0.53, +0.84] | 1.36 | 7.0% | +6.5% | 0.43 |
| IDX | 1h | v2 | 47 | 36.2% | -0.40 | [-0.76, -0.06] | 0.48 | 18.1% | -17.3% | -2.57 |
| IDX | 1h | v2-delay1 | 47 | 38.3% | -0.40 | [-0.73, -0.04] | 0.46 | 18.1% | -17.3% | -2.45 |
| IDX | 1h | v2-cost2x | 16 | 43.8% | -0.22 | [-0.75, +0.27] | 0.65 | 5.8% | -3.5% | -0.89 |
| IDX | 4h | v2 | 13 | 15.4% | -0.98 | [-1.31, -0.44] | 0.03 | 12.0% | -12.0% | -2.58 |
| IDX | 4h | v2-delay1 | 12 | 8.3% | -0.97 | [-1.32, -0.48] | 0.01 | 11.0% | -11.0% | -2.81 |
| IDX | 4h | v2-cost2x | 10 | 0.0% | -1.33 | [-1.42, -1.24] | 0.00 | 12.6% | -12.6% | -3.49 |
| IDX | 1d | v2 | 60 | 25.0% | -0.32 | [-0.60, -0.04] | 0.48 | 17.8% | -17.8% | -1.05 |
| IDX | 1d | v2-delay1 | 51 | 23.5% | -0.38 | [-0.66, -0.11] | 0.39 | 18.0% | -18.0% | -1.24 |
| IDX | 1d | v2-cost2x | 58 | 22.4% | -0.41 | [-0.68, -0.13] | 0.40 | 21.4% | -21.4% | -1.32 |
| US | 1h | v2 | 89 | 36.0% | -0.10 | [-0.49, +0.27] | 0.83 | 18.8% | -9.9% | -0.55 |
| US | 1h | v2-delay1 | 80 | 36.3% | -0.10 | [-0.51, +0.27] | 0.85 | 17.0% | -8.8% | -0.53 |
| US | 1h | v2-cost2x | 89 | 33.7% | -0.17 | [-0.55, +0.21] | 0.76 | 21.2% | -14.7% | -0.89 |
| US | 4h | v2 | 22 | 22.7% | -0.04 | [-0.71, +1.16] | 0.95 | 11.1% | -1.4% | -0.11 |
| US | 4h | v2-delay1 | 19 | 31.6% | -0.24 | [-0.77, +0.50] | 0.66 | 9.7% | -4.7% | -0.83 |
| US | 4h | v2-cost2x | 22 | 22.7% | -0.08 | [-0.75, +1.11] | 0.90 | 11.6% | -2.3% | -0.23 |
| US | 1d | v2 | 89 | 42.7% | +0.47 | [-0.13, +1.18] | 1.96 | 9.5% | +47.0% | 0.58 |
| US | 1d | v2-delay1 | 74 | 44.6% | +0.38 | [-0.18, +0.97] | 1.84 | 9.5% | +30.0% | 0.53 |
| US | 1d | v2-cost2x | 89 | 42.7% | +0.45 | [-0.15, +1.16] | 1.89 | 9.7% | +43.9% | 0.56 |

## 10. Pembanding: buy & hold dan entry acak (periode test)


### Buy & hold (rata-rata per aset)

| Pasar | TF | Aset | Return rata-rata | Max DD rata-rata |
| --- | --- | --- | --- | --- |
| CRYPTO | 4h | 10 | -65.2% | 79.7% |
| CRYPTO | 1d | 10 | -66.8% | 79.4% |
| IDX | 4h | 12 | -22.8% | 38.7% |
| IDX | 1d | 12 | -14.7% | 58.8% |
| US | 4h | 12 | +2.2% | 26.0% |
| US | 1d | 12 | +72.9% | 44.3% |

### Entry acak dengan exit yang sama (stop 3 ATR, trailing 5 ATR)

| Pasar | TF | Aset | Exp v2 (R) | Exp acak (R) | Persentil v2 vs acak |
| --- | --- | --- | --- | --- | --- |
| CRYPTO | 4h | 10 | +0.10 | -0.08 | 65% |
| CRYPTO | 1d | 7 | +0.33 | +0.03 | 64% |
| IDX | 4h | 2 | -1.01 | -0.19 | 10% |
| IDX | 1d | 10 | -0.23 | -0.20 | 44% |
| US | 4h | 3 | -0.74 | +0.13 | 13% |
| US | 1d | 12 | +0.64 | +0.25 | 51% |

## 11. Kalibrasi skor arah & nilai tiap komponen

Label = harga naik 1,5 ATR sebelum turun 1,5 ATR dalam 24 candle (simetris, dasar 50%). Return maju = 12 candle, dalam ATR.

### CRYPTO 1h

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 14919 | 49.6% | +0.02 |
| train | 26–40 | 66660 | 48.6% | -0.01 |
| train | 41–59 | 121658 | 49.2% | +0.05 |
| train | 60–74 | 71290 | 48.8% | +0.11 |
| train | 75–89 | 18263 | 48.5% | +0.27 |
| train | 90+ | 680 | 50.1% | +0.41 |
| test | 0–25 | 12047 | 48.0% | -0.07 |
| test | 26–40 | 45190 | 47.5% | -0.10 |
| test | 41–59 | 68767 | 47.0% | -0.08 |
| test | 60–74 | 36323 | 49.9% | +0.06 |
| test | 75–89 | 8153 | 52.0% | +0.11 |
| test | 90+ | 180 | 50.8% | +0.41 |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | 0.004 | 0.006 | -0.003 |
| structure | -0.023 | -0.024 | -0.014 |
| momentum | 0.004 | -0.009 | -0.003 |
| volume | -0.009 | -0.019 | -0.002 |
| levels | -0.013 | -0.019 | -0.012 |
| priceAction | -0.011 | -0.013 | -0.010 |
| volatility | -0.011 | -0.018 | -0.008 |
| skor total | -0.013 | -0.019 | -0.010 |

### CRYPTO 4h

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 3013 | 47.0% | -0.02 |
| train | 26–40 | 15563 | 48.0% | +0.09 |
| train | 41–59 | 30278 | 48.9% | +0.10 |
| train | 60–74 | 18507 | 49.1% | +0.28 |
| train | 75–89 | 5179 | 48.9% | +0.56 |
| train | 90+ | 152 | 52.6% | +1.50 |
| test | 0–25 | 2797 | 48.5% | +0.11 |
| test | 26–40 | 11648 | 48.1% | -0.06 |
| test | 41–59 | 18272 | 46.4% | -0.17 |
| test | 60–74 | 8060 | 47.3% | +0.07 |
| test | 75–89 | 1706 | 52.0% | +0.17 |
| test | 90+ | 17 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | 0.023 | 0.005 | 0.015 |
| structure | 0.003 | -0.008 | -0.051 |
| momentum | 0.016 | 0.039 | -0.051 |
| volume | 0.010 | 0.025 | -0.031 |
| levels | -0.005 | -0.004 | -0.031 |
| priceAction | -0.002 | -0.004 | -0.002 |
| volatility | -0.003 | 0.008 | -0.001 |
| skor total | 0.012 | 0.011 | -0.048 |

### CRYPTO 1d

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 496 | 53.8% | -0.01 |
| train | 26–40 | 3687 | 50.4% | +0.08 |
| train | 41–59 | 6726 | 50.8% | +0.29 |
| train | 60–74 | 4322 | 52.1% | +0.85 |
| train | 75–89 | 1072 | 53.9% | +1.47 |
| train | 90+ | 19 | – | – |
| test | 0–25 | 314 | 38.8% | -0.61 |
| test | 26–40 | 1762 | 44.7% | -0.29 |
| test | 41–59 | 3146 | 47.8% | -0.03 |
| test | 60–74 | 1366 | 43.4% | -0.16 |
| test | 75–89 | 322 | 50.5% | +0.23 |
| test | 90+ | 10 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | 0.034 | -0.079 | -0.065 |
| structure | 0.034 | 0.020 | 0.056 |
| momentum | 0.066 | 0.068 | 0.053 |
| volume | 0.072 | 0.075 | 0.015 |
| levels | -0.004 | -0.026 | 0.028 |
| priceAction | 0.014 | 0.005 | -0.053 |
| volatility | 0.027 | 0.010 | -0.029 |
| skor total | 0.063 | 0.027 | 0.006 |

### IDX 1h

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 2103 | 45.9% | -0.06 |
| train | 26–40 | 8166 | 50.1% | +0.04 |
| train | 41–59 | 13154 | 49.9% | -0.04 |
| train | 60–74 | 7601 | 49.1% | -0.12 |
| train | 75–89 | 1659 | 50.2% | -0.20 |
| train | 90+ | 24 | – | – |
| test | 0–25 | 1166 | 47.5% | -0.15 |
| test | 26–40 | 4472 | 46.1% | -0.44 |
| test | 41–59 | 5986 | 49.0% | -0.18 |
| test | 60–74 | 3041 | 50.1% | -0.14 |
| test | 75–89 | 563 | 48.7% | -0.27 |
| test | 90+ | 9 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | 0.002 | -0.011 | -0.045 |
| structure | -0.025 | -0.072 | 0.037 |
| momentum | -0.027 | -0.071 | 0.022 |
| volume | -0.023 | -0.042 | 0.008 |
| levels | 0.006 | -0.043 | -0.003 |
| priceAction | -0.001 | -0.008 | 0.009 |
| volatility | -0.001 | -0.009 | 0.002 |
| skor total | -0.022 | -0.068 | 0.013 |

### IDX 4h

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 1032 | 45.3% | -0.05 |
| train | 26–40 | 3644 | 48.6% | -0.02 |
| train | 41–59 | 5329 | 48.3% | -0.09 |
| train | 60–74 | 3091 | 48.6% | -0.09 |
| train | 75–89 | 646 | 48.3% | -0.11 |
| train | 90+ | 10 | – | – |
| test | 0–25 | 685 | 50.0% | -0.03 |
| test | 26–40 | 2110 | 49.0% | -0.24 |
| test | 41–59 | 2548 | 47.8% | -0.36 |
| test | 60–74 | 1103 | 47.7% | -0.37 |
| test | 75–89 | 144 | 37.8% | -0.96 |
| test | 90+ | 0 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | 0.006 | 0.060 | -0.105 |
| structure | -0.013 | -0.046 | -0.040 |
| momentum | -0.012 | -0.062 | -0.012 |
| volume | -0.017 | -0.077 | -0.024 |
| levels | -0.017 | -0.033 | -0.008 |
| priceAction | -0.015 | -0.029 | 0.018 |
| volatility | -0.003 | -0.021 | 0.017 |
| skor total | -0.018 | -0.041 | -0.052 |

### IDX 1d

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 875 | 51.1% | +0.12 |
| train | 26–40 | 4616 | 54.3% | +0.19 |
| train | 41–59 | 10761 | 52.4% | -63005069070071176.00 |
| train | 60–74 | 7501 | 51.3% | +0.24 |
| train | 75–89 | 1810 | 47.2% | +0.13 |
| train | 90+ | 33 | 34.4% | +0.06 |
| test | 0–25 | 931 | 52.9% | -0.14 |
| test | 26–40 | 3695 | 47.3% | -0.15 |
| test | 41–59 | 5355 | 48.0% | -0.08 |
| test | 60–74 | 3243 | 50.2% | +0.09 |
| test | 75–89 | 757 | 47.9% | -0.35 |
| test | 90+ | 11 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | 0.001 | -0.059 | 0.004 |
| structure | 0.018 | 0.037 | 0.047 |
| momentum | -0.007 | 0.014 | -0.019 |
| volume | 0.014 | 0.015 | 0.026 |
| levels | -0.012 | 0.015 | 0.007 |
| priceAction | -0.034 | -0.032 | -0.021 |
| volatility | -0.022 | -0.020 | -0.028 |
| skor total | -0.000 | 0.002 | 0.019 |

### US 1h

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 1505 | 53.0% | +0.13 |
| train | 26–40 | 6858 | 52.2% | +0.29 |
| train | 41–59 | 11452 | 51.7% | +0.12 |
| train | 60–74 | 9638 | 52.2% | +0.17 |
| train | 75–89 | 3063 | 53.6% | +0.14 |
| train | 90+ | 88 | 56.8% | -0.12 |
| test | 0–25 | 803 | 50.5% | +0.49 |
| test | 26–40 | 3775 | 52.0% | +0.22 |
| test | 41–59 | 6246 | 49.7% | -0.00 |
| test | 60–74 | 4348 | 47.4% | +0.06 |
| test | 75–89 | 1196 | 47.4% | -0.16 |
| test | 90+ | 26 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | -0.002 | -0.076 | -0.012 |
| structure | 0.009 | -0.042 | -0.069 |
| momentum | 0.014 | -0.054 | -0.017 |
| volume | -0.023 | -0.030 | -0.020 |
| levels | 0.002 | -0.028 | -0.030 |
| priceAction | 0.006 | 0.006 | 0.001 |
| volatility | -0.009 | -0.003 | -0.010 |
| skor total | 0.003 | -0.063 | -0.045 |

### US 4h

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 316 | 59.2% | +0.64 |
| train | 26–40 | 1872 | 57.5% | +0.33 |
| train | 41–59 | 3566 | 53.6% | +0.19 |
| train | 60–74 | 3024 | 52.5% | +0.17 |
| train | 75–89 | 1104 | 55.3% | +0.29 |
| train | 90+ | 18 | – | – |
| test | 0–25 | 191 | 51.6% | -0.04 |
| test | 26–40 | 973 | 54.1% | +0.36 |
| test | 41–59 | 1947 | 53.1% | +0.25 |
| test | 60–74 | 1402 | 49.9% | +0.09 |
| test | 75–89 | 423 | 46.3% | -0.29 |
| test | 90+ | 6 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | -0.013 | -0.045 | -0.045 |
| structure | -0.008 | -0.155 | -0.029 |
| momentum | -0.014 | -0.110 | -0.059 |
| volume | -0.033 | -0.078 | -0.020 |
| levels | -0.019 | -0.064 | -0.011 |
| priceAction | -0.005 | -0.010 | 0.018 |
| volatility | -0.022 | -0.015 | 0.005 |
| skor total | -0.021 | -0.140 | -0.047 |

### US 1d

| Split | Skor | Candle | P(naik dulu) | Return 12 candle (ATR) |
| --- | --- | --- | --- | --- |
| train | 0–25 | 484 | 59.1% | +0.78 |
| train | 26–40 | 4257 | 57.9% | +0.56 |
| train | 41–59 | 9965 | 55.4% | +0.38 |
| train | 60–74 | 8633 | 55.4% | +0.36 |
| train | 75–89 | 2484 | 53.3% | +0.38 |
| train | 90+ | 35 | 51.4% | +0.36 |
| test | 0–25 | 352 | 56.2% | +0.34 |
| test | 26–40 | 2432 | 55.8% | +0.41 |
| test | 41–59 | 5679 | 53.1% | +0.26 |
| test | 60–74 | 4737 | 53.0% | +0.33 |
| test | 75–89 | 1436 | 51.7% | +0.09 |
| test | 90+ | 16 | – | – |

Korelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:

| Komponen | IC train | IC validation | IC test |
| --- | --- | --- | --- |
| htf | -0.045 | -0.001 | -0.009 |
| structure | -0.009 | -0.019 | -0.035 |
| momentum | -0.022 | 0.009 | -0.012 |
| volume | -0.028 | -0.025 | -0.022 |
| levels | 0.004 | -0.006 | -0.021 |
| priceAction | -0.011 | -0.014 | 0.001 |
| volatility | -0.005 | 0.001 | -0.010 |
| skor total | -0.027 | -0.014 | -0.030 |

## 12. Precision / recall sinyal long (crypto, test)

Peluang = harga naik 2 ATR sebelum turun 1 ATR dalam 20 candle setelah open berikutnya.
| TF | Sinyal | Precision | Base rate | Recall | False positive rate |
| --- | --- | --- | --- | --- | --- |
| 1h | 826 | 31.7% | 29.4% | 0.52% | 0.468% |
| 4h | 198 | 38.9% | 29.4% | 0.62% | 0.403% |
| 1d | 33 | 42.4% | 27.9% | 0.73% | 0.381% |

Recall sengaja rendah: engine dirancang diam di sebagian besar candle. Yang dinilai: precision di atas base rate.
