# Rencana trade, biaya & eksekusi

Kode: `src/features/signals/engine/risk.ts`, `profiles.ts`, `lifecycle.ts`.

Semua rencana trade **hipotetis**. App tidak mengirim order, tidak memegang dana, dan tidak menyimpan API key
exchange. Angka rugi/untung di kartu sinyal adalah ilustrasi untuk "nilai posisi" yang diisi user.

## Rencana per sinyal

| Bagian | Aturan |
|---|---|
| Stop loss | Dari setup strategi (lihat [TRADING_STRATEGIES.md](TRADING_STRATEGIES.md)), dibulatkan ke tick ke arah yang lebih aman |
| Zona entry | Close ± 0,3 ATR, tidak lebih dari setengah jarak ke stop, dibulatkan ke tick |
| Risiko (1R) | Jarak tengah zona entry ke stop |
| TP1–TP3 | Kelipatan R dari aturan keluar strategi. Target yang melewati support/resistance lawan dipotong ke 0,1 ATR sebelum zona itu (ditandai "dibatasi level") |
| Invalidasi | Level yang membatalkan ide (mis. level breakout); close melewatinya sebelum entry → INVALIDATED |
| R:R bersih | Ke TP2, setelah biaya masuk & keluar |
| Biaya (R) | Biaya bolak-balik dalam kelipatan risiko. Di atas batas preset → sinyal diblokir |
| Berlaku | 1–3 candle setelah konfirmasi (per timeframe). Tidak terisi → EXPIRED |
| Perkiraan lama posisi | Dari profil timeframe (mis. 4H: beberapa hari – beberapa minggu) |
| Tick | IDX: tabel fraksi harga BEI. US: 0,01 (0,0001 di bawah $1). Crypto: disimpulkan dari desimal data |

Strategi dengan trailing stop menutup posisi lewat trailing (4–5 ATR dari ekstrem, berlaku mulai candle
berikutnya); TP1–3 hanya referensi. Strategi lain keluar 50% di TP1 dan 50% di TP2, atau ditutup setelah
batas waktu (20/40 candle).

## Model biaya

Biaya per sisi = fee + slippage + setengah spread, dalam persen harga.

| Pasar | Fee beli | Fee jual | Slippage | ½ spread |
|---|---|---|---|---|
| Crypto spot | 0,10% | 0,10% | 0,05% | 0,01% |
| Crypto perpetual | 0,05% | 0,05% | 0,03% | 0,01% |
| Saham IDX | 0,15% | 0,25% (termasuk PPh final 0,1%) | 0,05% | ½ tick |
| Saham US | 0% | 0,01% | 0,03% | 0,02% |
| Saham bursa lain | 0,10% | 0,10% | 0,05% | 0,05% |

Ini **asumsi** setara tarif ritel umum, bukan tarif broker/exchange user. Funding rate perpetual, pajak
selain di atas, dan dampak ukuran order besar tidak dimodelkan. Uji ketahanan dengan biaya 2× ada di
backtest-results bagian 9.

## Eksekusi hipotetis

Satu fungsi (`lifecycle.ts`) dipakai untuk chart dan backtest, dengan aturan yang sengaja konservatif:

1. Sinyal diketahui saat candle close → entry paling cepat di **open candle berikutnya**.
2. Open di dalam zona → terisi di open. Open di luar zona → terisi saat harga kembali ke tepi zona (limit).
   Terisi di tengah candle tidak boleh memakai target di candle yang sama.
3. Stop dan target tersentuh di candle yang sama → **stop dianggap lebih dulu**, kecuali data timeframe lebih
   kecil membuktikan target lebih dulu (backtest memakai data 15m/1m bila ada).
4. Gap melewati stop/target → terisi di harga open, bukan di level.
5. Trailing stop dan breakeven baru berlaku mulai candle berikutnya.
6. Hasil dicatat dalam R bersih (setelah biaya), plus MFE/MAE (pergerakan terbaik/terburuk selama posisi).

Uji ketahanan: eksekusi terlambat satu candle (`executionDelayBars`) ada di backtest-results bagian 9.

## Pengelolaan risiko yang disarankan (di luar engine)

Engine tidak menentukan ukuran posisi. Angka "Return" di laporan backtest memakai risiko 1% equity per trade
tanpa batas posisi lintas aset — itu cara membaca hasil, bukan rekomendasi. Drawdown historis strategi yang
paling menjanjikan (crypto 4H) mencapai ±26–36% pada risiko 1% per trade.

## Yang tidak dilakukan engine

- Tidak mengeksekusi order atau menghubungi broker/exchange.
- Tidak menjamin hasil. Semua angka uji adalah hasil masa lalu dengan asumsi di atas.
- Tidak memberi sinyal short untuk instrumen yang tidak bisa di-short (spot, saham) — hanya peringatan bearish.
