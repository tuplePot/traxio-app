# Skor & bias

Kode: `src/features/signals/engine/scoring.ts` dan `bias.ts`.

> **Skor bukan peluang menang.** Skor merangkum seberapa banyak bukti teknikal yang searah. Di backtest
> (backtest-results bagian 11) peluang harga naik 1,5 ATR lebih dulu berada di 47–53% untuk semua kelompok
> skor, dan korelasi peringkat skor dengan return berikutnya ≈ 0. Skor dipakai sebagai syarat minimum dan
> penjelasan, tidak sebagai pemicu dan tidak sebagai probabilitas.

## Skor bukti per arah

Untuk tiap arah (bull dan bear) dihitung tujuh komponen bernilai 0–1, lalu dikali bobot. Total maksimum 100.

| Komponen | Bobot | Isi (contoh untuk bull) |
|---|---|---|
| Tren timeframe besar | 20 | 60% tren timeframe konfirmasi + 40% timeframe utama (kuat naik = 1, naik = 0,7, sideways = 0, turun bernilai negatif lalu dipotong ke 0) |
| Struktur pasar | 20 | Bias swing naik 0,4 · tren struktur naik 0,3 · BOS/CHoCH naik dalam 10 candle 0,2 · di zona demand atau retest 0,1 · breakout turun yang gagal −0,3 |
| Momentum | 15 | RSI di atas 50 (penuh di 65) 0,5 · histogram MACD positif 0,25 (+0,1 bila menguat) · divergensi ±0,15 |
| Volume | 15 | Volume relatif di atas 0,8× pada candle naik 0,4 · OBV di atas rata-ratanya 0,3 · CMF positif 0,3. Sumber tanpa volume = 0 di kedua sisi |
| Support & resistance | 10 | Ruang ke resistance ≥ 3 ATR 0,6 (≥ 1,5 ATR 0,3) · dekat di atas support 0,4 · BOS baru 0,4 |
| Price action | 10 | Close di 30% teratas rentang 0,3 · candle breakout 1 · pola pembalikan bullish di support / pullback tren 1 (di tempat lain 0,4) |
| Volatilitas | 10 | Normal 0,5 · rendah 0,3 · tinggi 0,25 · ekstrem 0 · ekspansi searah atau lepas dari squeeze +0,5 |

## Skor arah dan klasifikasi

`skor arah = 50 + (bukti bull − bukti bear) / 2`, dibatasi 0–100.

| Skor (dibulatkan) | Klasifikasi |
|---|---|
| 90–100 | STRONG BUY |
| 75–89 | BUY |
| 60–74 | WEAK BUY |
| 41–59 | NEUTRAL / WAIT |
| 26–40 | WEAK SELL |
| 11–25 | SELL |
| 0–10 | STRONG SELL |

Klasifikasi menggambarkan keadaan candle; **sinyal** hanya muncul dari setup strategi yang lolos filter
(skor minimal adalah salah satu filternya). Jadi bisa saja skor "BUY" tanpa sinyal (tidak ada setup), atau
sinyal reversal dengan skor netral (filter skor reversal 30 poin lebih longgar).

Penanda di chart: STRONG BUY/SELL bila klasifikasi sinyal STRONG_*, selain itu BUY/SELL.

## Bias multi-timeframe

Bukan voting dan bukan rata-rata polos dari 8 timeframe.

1. Timeframe dikelompokkan ke 4 tingkatan: **makro** (1W, 1D) bobot 40%, **swing** (4H, 1H) 30%,
   **intraday** (30m, 15m) 20%, **scalping** (5m, 1m) 10%.
2. Deviasi tingkatan = rata-rata (skor arah − 50) timeframe di dalamnya yang punya data segar. Timeframe
   dengan data terlambat diabaikan dan disebut di penjelasan.
3. Komposit = rata-rata berbobot deviasi tingkatan yang punya data (bobot dinormalisasi; "cakupan" = jumlah
   bobot yang tersedia).
4. Makro dan swing berlawanan (masing-masing |deviasi| ≥ 10) → komposit dipotong setengah dan dicatat
   sebagai konflik.
5. Bias = Bullish bila komposit ≥ +8, Bearish bila ≤ −8, selain itu Netral. Kekuatan = |komposit| × 2.
6. **Keselarasan HTF**: makro & swing sama-sama naik/turun → searah; selain itu campuran.
7. **Momentum jangka pendek** = (2 × intraday + scalping) / 3. Berlawanan dengan makro (atau swing bila makro
   netral) → dicatat sebagai konflik "bisa koreksi sementara".
8. Cakupan < 50% → peringatan "bias kurang dapat diandalkan".

Bobot dan ambang ini adalah pilihan desain, bukan hasil optimasi; bias tidak di-backtest sebagai sinyal.
