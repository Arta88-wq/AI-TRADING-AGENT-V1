# AI Trading Agent Android — Starter v1.0

Proyek Android Studio (Kotlin + Jetpack Compose) untuk menguji koneksi Twelve Data dan membaca candle dari empat instrumen:
- XAU/USD
- EUR/USD
- GBP/USD
- USD/JPY

Timeframe: M5, M15, H1, H4, D1.

## Status fitur
- [x] Input API Key Twelve Data (hanya di memori selama aplikasi terbuka)
- [x] Memilih timeframe
- [x] Mengambil 30 candle per instrumen
- [x] Menampilkan harga close candle terbaru dan waktu candle
- [x] Menangani pesan error API
- [ ] Indikator EMA, RSI, MACD, ATR
- [ ] Analisis SMC/ICT
- [ ] Mesin sinyal dan manajemen risiko
- [ ] Notifikasi latar belakang
- [ ] Integrasi resmi akun MT5/Exness

PENTING: versi ini BELUM membuat sinyal trading dan TIDAK mengeksekusi order. Ini hanya fondasi pengujian koneksi dan data candle. Data Twelve Data dapat berbeda dari harga bid/ask dan harga eksekusi Exness.

## Membuka proyek
1. Ekstrak ZIP.
2. Buka Android Studio.
3. Pilih File > Open.
4. Pilih folder `AITradingAgent` (folder yang berisi `settings.gradle.kts`).
5. Tunggu Gradle Sync selesai.
6. Jalankan di emulator atau HP Android dengan USB debugging.

## Membuat APK
1. Pilih Build > Build Bundle(s) / APK(s) > Build APK(s).
2. Tunggu proses selesai.
3. Klik Locate pada notifikasi Build APK.
4. APK debug biasanya berada di `app/build/outputs/apk/debug/app-debug.apk`.

## Persyaratan
- Android Studio versi yang mendukung Android Gradle Plugin 8.7.3.
- JDK 17.
- Android SDK Platform 35.
- Koneksi internet saat Gradle pertama kali mengunduh dependencies.

## API Key
Daftarkan akun di https://twelvedata.com/
Masukkan API Key langsung ke aplikasi saat dijalankan. Jangan commit API Key ke Git, jangan menaruhnya di source code, dan jangan mengirimkannya ke chat.
Untuk rilis produksi, jangan mengandalkan API key yang tertanam di aplikasi client; gunakan backend/proxy yang aman dan patuhi ketentuan lisensi/redistribusi data Twelve Data.
