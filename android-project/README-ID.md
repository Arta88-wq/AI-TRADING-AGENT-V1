# AI Trading Agent Android — v2.0 (Complete)

Proyek Android Studio (Kotlin + Jetpack Compose) untuk analisis teknikal, SMC/ICT, mesin sinyal, manajemen risiko Exness MT5, dan notifikasi latar belakang untuk empat instrumen:
- XAU/USD
- EUR/USD
- GBP/USD
- USD/JPY

Timeframe: M5, M15, H1, H4, D1.

## Status Fitur v2.0
- [x] Input API Key Twelve Data (hanya di memori) + Mode Feed Publik Gratis (Yahoo Finance)
- [x] Pemindai Multi-Timeframe (M5, M15, H1, H4, D1) hingga 220 candle
- [x] Indikator EMA (20, 50, 200), RSI (14), MACD (12, 26, 9), ATR (14)
- [x] Analisis SMC/ICT: Swing High/Low, BOS & CHoCH, Order Block, Fair Value Gap (FVG), Equilibrium 50%
- [x] Chart Candlestick Compose Canvas dengan overlay EMA, OB, FVG, Entry/SL/TP
- [x] Mesin Sinyal Konfluensi (BUY / SELL / WAIT) + Rincian Faktor
- [x] Kalkulator Lot & Risiko Exness MT5 + Salin Ticket Order
- [x] Notifikasi Latar Belakang via WorkManager (interval 15 menit)
- [x] Jurnal Sinyal lokal di perangkat (SharedPreferences)

PENTING: Aplikasi ini adalah alat bantu analisis sinyal (**Signal Only**) dan **TIDAK** mengeksekusi order otomatis ke broker. Selalu verifikasi harga Bid/Ask dan spread langsung di terminal Exness MT5 Anda.

## Membuka Proyek & Membuat APK
1. Ekstrak ZIP ke folder `AITradingAgent`.
2. Buka Android Studio > File > Open > pilih folder `AITradingAgent`.
3. Tunggu Gradle Sync selesai (JDK 17, Android SDK 35).
4. Pilih Build > Build Bundle(s) / APK(s) > Build APK(s).
5. APK debug tersedia di `app/build/outputs/apk/debug/app-debug.apk`.
