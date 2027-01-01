# Installer Windows — eRapor PK

Panduan instalasi dan penggunaan server lokal **eRapor PK** pada komputer Windows 10/11 (64-bit).

## Prasyarat
- **Node.js LTS (>= 20)**: unduh dari https://nodejs.org
- Koneksi internet saat pertama kali memasang dependensi dan browser Chromium (untuk cetak PDF).

## Cara Instalasi
1. Buka **PowerShell** pada folder proyek (`d:\eraporpkbm`).
2. Jalankan perintah berikut:
   ```powershell
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   .\installer\install-windows.ps1
   ```
   Opsi tambahan:
   - `-Port 5000` : menentukan port lokal (default `5000`)
   - `-SkipChromium` : melewati pemasangan browser Chromium (jika sudah terpasang)
   - `-NoShortcut` : tidak membuat shortcut di Desktop

3. Installer akan:
   - Memeriksa versi Node.js & prasyarat sistem
   - Memasang dependensi (`npm.cmd ci` / `npm.cmd install`)
   - Memasang Chromium untuk PDF (`npx.cmd playwright install chromium`)
   - Membuat `.env.local` **hanya jika belum ada** (tidak menimpa data pengguna)
   - Menjalankan build produksi (`npm.cmd run build`) & cek stabilisasi (`.next/BUILD_ID`)
   - Tidak membuat shortcut Desktop untuk **`eRapor PK Setup`**; shortcut **`eRapor PK`** hanya dibuat di Desktop **setelah** pemasangan selesai

## Menjalankan & Menghentikan
- **Mulai:** aplikasi otomatis berjalan di latar belakang tanpa pop-up konsol setelah instalasi selesai. Untuk membuka ulang, jalankan `installer\start-eraporpk.vbs` atau `installer\start-eraporpk.bat`.
- **Berhenti:** jalankan `installer\stop-eraporpk.bat`.

## Browser PDF Otomatis
Installer & aplikasi otomatis mendeteksi **Chromium**, **Google Chrome**, **Microsoft Edge**, atau **Brave** yang sudah terpasang. Jika salah satunya tersedia, installer **tidak** mengunduh atau melakukan auto-update browser tambahan.

## Developer
- Repository / Developer: https://github.com/rqu-dev/eraporpkbm

## Pembaruan Aplikasi
Jalankan ulang `.\installer\install-windows.ps1`. Database SQLite dan file `.env.local` yang sudah ada **tidak akan dihapus atau ditimpa**.
