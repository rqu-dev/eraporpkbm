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
- Checklist real-time: **Node.js LTS (>= 20)**, **Google Chrome / Chromium PDF**, **Berkas Proyek (`package.json`)**, dan **Keamanan Database (`data/`)**.
- Tombol **Unduh / Perbarui otomatis** untuk Node.js LTS & Google Chrome melalui `winget`.
- Menjalankan `installer\install-windows.ps1` untuk build produksi & membuka aplikasi langsung dari tombol **Buka Aplikasi**.
