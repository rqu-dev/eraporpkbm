# Installer GUI eRapor PK — Tauri v2

Aplikasi installer desktop native **Tauri v2** (HTML/CSS/JS + Rust + WebView2) untuk Windows 10/11.

## Prasyarat Build Tauri v2
1. **Rust toolchain (`rustc` & `cargo`)**:
   ```powershell
   winget install Rustlang.Rustup
   ```
2. **Visual Studio Build Tools (C++ workload)** (dibutuhkan oleh compiler Rust di Windows).
3. **Microsoft Edge WebView2 Runtime** (sudah bawaan di Windows 11).

## Cara Menjalankan & Build `.EXE`
```powershell
cd installer-tauri
npm.cmd install
npm.cmd run dev     # pratinjau jendela Tauri v2
npm.cmd run build   # hasil: src-tauri/target/release/bundle/nsis/eRapor PK Setup_1.0.0_x64-setup.exe
```

## Fitur
- Header identitas **eRapor PK** (`Navy #153B68` + `Toska #72E0CF`) & versi build otomatis dari `Cargo.toml`.
- Tidak membuat shortcut Desktop untuk **eRapor PK Setup** (integrasi NSIS hook `src-tauri/windows/hooks.nsh`).
- Shortcut Desktop **`eRapor PK`** hanya dibuat **setelah** pemasangan, build produksi, dan cek stabilisasi selesai.
- Checklist real-time: **Node.js LTS (>= 20)**, **Google Chrome / Chromium PDF**, **Berkas Proyek (`package.json` & `.next/BUILD_ID`)**, **Keamanan Database (`data/`)**, dan **Shortcut Desktop eRapor PK**.
- Auto-update prasyarat (tombol **Update Prasyarat** maupun otomatis saat instalasi) untuk **Node.js LTS** & **Google Chrome** melalui `winget`.
- Menjalankan ekstraksi bundle, `npm ci`, Playwright Chromium, build produksi, dan membuka aplikasi langsung dari tombol **Buka Aplikasi**.
