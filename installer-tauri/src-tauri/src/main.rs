#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;
use tauri::{Emitter, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const DEVELOPER_URL: &str = "https://github.com/rqu-dev/eraporpkbm";

#[derive(Serialize, Clone)]
struct CheckItem {
    id: String,
    title: String,
    status: String, // "ok" | "warn" | "error"
    detail: String,
}

#[derive(Serialize)]
struct SystemReport {
    version: String,
    developer_url: String,
    checks: Vec<CheckItem>,
    can_install: bool,
}

#[derive(Serialize, Clone)]
struct ProgressEvent {
    step: u8,     // 1 = Periksa, 2 = Pasang & Build, 3 = Selesai
    percent: u8,  // 0..100
    status: String,
    log: String,
}

fn emit_progress(app: &tauri::AppHandle, step: u8, percent: u8, status: &str, log: &str) {
    let _ = app.emit(
        "install-progress",
        ProgressEvent {
            step,
            percent,
            status: status.to_string(),
            log: log.to_string(),
        },
    );
}

fn hidden_cmd(prog: &str) -> Command {
    let mut cmd = Command::new(prog);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn powershell_exe() -> String {
    if let Ok(root) = std::env::var("SystemRoot") {
        let p = Path::new(&root)
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");
        if p.exists() {
            return p.to_string_lossy().to_string();
        }
    }
    "powershell.exe".into()
}

fn cmd_output(prog: &str, args: &[&str]) -> Option<String> {
    let out = hidden_cmd(prog).args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

fn refresh_process_path() {
    let ps = powershell_exe();
    let script = r#"$m = [Environment]::GetEnvironmentVariable('Path','Machine'); $u = [Environment]::GetEnvironmentVariable('Path','User'); Write-Output "$m;$u""#;
    if let Some(combined) = cmd_output(&ps, &["-NoProfile", "-Command", script]) {
        if !combined.trim().is_empty() {
            std::env::set_var("PATH", combined.trim());
        }
    }
}

fn node_major_version() -> u32 {
    cmd_output("node", &["-v"])
        .and_then(|v| {
            v.trim_start_matches('v')
                .split('.')
                .next()
                .and_then(|s| s.parse().ok())
        })
        .unwrap_or(0)
}

fn has_playwright_chromium() -> bool {
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let cache = Path::new(&local).join("ms-playwright");
        if let Ok(entries) = fs::read_dir(cache) {
            for e in entries.flatten() {
                let name = e.file_name().to_string_lossy().to_lowercase();
                if name.starts_with("chromium") {
                    return true;
                }
            }
        }
    }
    false
}

/// Detects any supported Chromium-based browser on Windows:
/// Chromium, Google Chrome, Microsoft Edge, Brave, or Playwright Chromium.
fn find_supported_browser() -> Option<(String, String)> {
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into());
    let pf86 =
        std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| r"C:\Program Files (x86)".into());
    let local = std::env::var("LOCALAPPDATA").unwrap_or_default();

    let mut candidates: Vec<(&str, String)> = vec![
        ("Chromium", format!(r"{}\Chromium\Application\chrome.exe", pf)),
        ("Chromium", format!(r"{}\Chromium\Application\chrome.exe", pf86)),
        ("Google Chrome", format!(r"{}\Google\Chrome\Application\chrome.exe", pf)),
        ("Google Chrome", format!(r"{}\Google\Chrome\Application\chrome.exe", pf86)),
        ("Microsoft Edge", format!(r"{}\Microsoft\Edge\Application\msedge.exe", pf)),
        ("Microsoft Edge", format!(r"{}\Microsoft\Edge\Application\msedge.exe", pf86)),
        ("Brave", format!(r"{}\BraveSoftware\Brave-Browser\Application\brave.exe", pf)),
        ("Brave", format!(r"{}\BraveSoftware\Brave-Browser\Application\brave.exe", pf86)),
    ];

    if !local.is_empty() {
        candidates.push(("Chromium", format!(r"{}\Chromium\Application\chrome.exe", local)));
        candidates.push(("Google Chrome", format!(r"{}\Google\Chrome\Application\chrome.exe", local)));
        candidates.push(("Microsoft Edge", format!(r"{}\Microsoft\Edge\Application\msedge.exe", local)));
        candidates.push(("Brave", format!(r"{}\BraveSoftware\Brave-Browser\Application\brave.exe", local)));
    }

    for (name, p) in candidates {
        if Path::new(&p).exists() {
            return Some((name.to_string(), p));
        }
    }

    if has_playwright_chromium() {
        return Some(("Chromium Playwright".to_string(), "ms-playwright".to_string()));
    }

    None
}

fn desktop_shortcut_path(name: &str) -> Option<PathBuf> {
    let ps = powershell_exe();
    let desktop = cmd_output(
        &ps,
        &[
            "-NoProfile",
            "-Command",
            "[Environment]::GetFolderPath('Desktop')",
        ],
    )?;
    if desktop.is_empty() {
        return None;
    }
    Some(PathBuf::from(desktop).join(name))
}

fn remove_setup_shortcuts() {
    for name in ["eRapor PK Setup.lnk", "eRapor.PK.Setup.lnk"] {
        if let Some(p) = desktop_shortcut_path(name) {
            let _ = fs::remove_file(p);
        }
    }
}

fn find_bundled_zip(app: &tauri::AppHandle) -> Option<PathBuf> {
    if let Ok(res_dir) = app.path().resource_dir() {
        let candidate1 = res_dir.join("resources").join("app-bundle.zip");
        if candidate1.exists() {
            return Some(candidate1);
        }
        let candidate2 = res_dir.join("app-bundle.zip");
        if candidate2.exists() {
            return Some(candidate2);
        }
    }
    let local = PathBuf::from("resources").join("app-bundle.zip");
    if local.exists() {
        return Some(local);
    }
    None
}

fn is_port_listening(port: u16) -> bool {
    let addr = format!("127.0.0.1:{}", port);
    if let Ok(sock) = addr.parse() {
        return TcpStream::connect_timeout(&sock, Duration::from_millis(250)).is_ok();
    }
    false
}

fn stop_port_silent(port: u16) {
    let stop_cmd = format!(
        "for /f \"tokens=5\" %P in ('netstat -ano ^| findstr \":{} \" ^| findstr \"LISTENING\"') do taskkill /PID %P /F",
        port
    );
    let _ = hidden_cmd("cmd.exe").args(["/c", &stop_cmd]).output();
}

fn start_server_background(project_dir: &str, port: u16) -> Result<bool, String> {
    if is_port_listening(port) {
        return Ok(false); // already running
    }

    let proj = Path::new(project_dir);
    let next_bin = proj
        .join("node_modules")
        .join("next")
        .join("dist")
        .join("bin")
        .join("next");

    if next_bin.exists() {
        hidden_cmd("node")
            .args([
                next_bin.to_string_lossy().as_ref(),
                "start",
                "-H",
                "0.0.0.0",
                "-p",
                &port.to_string(),
            ])
            .current_dir(proj)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan server latar belakang: {}", e))?;
    } else {
        hidden_cmd("npm.cmd")
            .args(["run", "start"])
            .current_dir(proj)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan npm start: {}", e))?;
    }

    // Wait briefly until server listens (max ~6s)
    for _ in 0..24 {
        if is_port_listening(port) {
            return Ok(true);
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    Ok(true)
}

#[tauri::command]
fn check_system(app: tauri::AppHandle, project_dir: String) -> SystemReport {
    refresh_process_path();
    let mut checks = Vec::new();

    // 1. Node.js LTS
    let node_ver = cmd_output("node", &["-v"]);
    let node_ok = match &node_ver {
        Some(v) => {
            let major: u32 = v
                .trim_start_matches('v')
                .split('.')
                .next()
                .and_then(|s| s.parse().ok())
                .unwrap_or(0);
            if major >= 20 {
                checks.push(CheckItem {
                    id: "node".into(),
                    title: "Node.js LTS (>= 20)".into(),
                    status: "ok".into(),
                    detail: format!("Terpasang {} — tidak perlu auto-update", v),
                });
                true
            } else {
                checks.push(CheckItem {
                    id: "node".into(),
                    title: "Node.js LTS (>= 20)".into(),
                    status: "warn".into(),
                    detail: format!("Terpasang {} — disarankan >= v20 LTS", v),
                });
                false
            }
        }
        None => {
            checks.push(CheckItem {
                id: "node".into(),
                title: "Node.js LTS (>= 20)".into(),
                status: "error".into(),
                detail: "Belum terpasang — klik Pasang Otomatis atau instal manual".into(),
            });
            false
        }
    };

    // 2. npm
    let npm_ver = cmd_output("npm.cmd", &["-v"]);
    let npm_ok = npm_ver.is_some();
    checks.push(CheckItem {
        id: "npm".into(),
        title: "npm Package Manager".into(),
        status: if npm_ok { "ok".into() } else { "error".into() },
        detail: npm_ver
            .map(|v| format!("Terpasang v{}", v))
            .unwrap_or_else(|| "Tersedia setelah Node.js terpasang".into()),
    });

    // 3. Browser PDF: Chromium / Chrome / Edge / Brave
    let browser = find_supported_browser();
    checks.push(CheckItem {
        id: "chrome".into(),
        title: "Browser PDF (Chromium / Chrome / Edge / Brave)".into(),
        status: if browser.is_some() { "ok".into() } else { "warn".into() },
        detail: match browser {
            Some((name, _)) => format!("{} terdeteksi — tidak perlu auto-update/unduh", name),
            None => "Belum terdeteksi — akan diunduh otomatis saat instalasi".into(),
        },
    });

    // 4. Project Folder or Bundled Complete App Archive
    let pkg_path = Path::new(&project_dir).join("package.json");
    let build_id = Path::new(&project_dir).join(".next").join("BUILD_ID");
    let has_bundle = find_bundled_zip(&app).is_some();
    let proj_ok = pkg_path.exists() || has_bundle;
    checks.push(CheckItem {
        id: "project".into(),
        title: "Berkas Proyek & Build".into(),
        status: if proj_ok { "ok".into() } else { "error".into() },
        detail: if pkg_path.exists() && build_id.exists() {
            format!("Build produksi siap di {}", project_dir)
        } else if pkg_path.exists() {
            format!("Sumber ditemukan di {} (siap build)", project_dir)
        } else if has_bundle {
            format!(
                "Paket lengkap v{} siap diekstrak ke {}",
                env!("CARGO_PKG_VERSION"),
                project_dir
            )
        } else {
            format!("package.json tidak ditemukan di {}", project_dir)
        },
    });

    // 5. Database safety
    let data_exists = Path::new(&project_dir).join("data").exists();
    checks.push(CheckItem {
        id: "data".into(),
        title: "Database & Data Lama".into(),
        status: "ok".into(),
        detail: if data_exists {
            "Folder data ditemukan — aman & tidak ditimpa".into()
        } else {
            "Instalasi bersih — database dibuat otomatis".into()
        },
    });

    SystemReport {
        version: env!("CARGO_PKG_VERSION").into(),
        developer_url: DEVELOPER_URL.into(),
        checks,
        can_install: proj_ok && (node_ok || has_bundle || node_ver.is_none()),
    }
}

fn install_node_lts_sync() -> Result<String, String> {
    if node_major_version() >= 20 {
        return Ok("Node.js LTS sudah terpasang (>= v20) — dilewati.".into());
    }
    let status = hidden_cmd("winget")
        .args([
            "install",
            "--id",
            "OpenJS.NodeJS.LTS",
            "-e",
            "--silent",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .output()
        .map_err(|e| format!("Gagal menjalankan winget: {}", e))?;
    if status.status.success() {
        return Ok("Node.js LTS berhasil dipasang.".into());
    }
    let up = hidden_cmd("winget")
        .args([
            "upgrade",
            "--id",
            "OpenJS.NodeJS.LTS",
            "-e",
            "--silent",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .output()
        .map_err(|e| format!("Gagal memperbarui Node.js: {}", e))?;
    if up.status.success() {
        Ok("Node.js LTS berhasil diperbarui.".into())
    } else {
        Err("Unduh manual dari https://nodejs.org".into())
    }
}

fn install_browser_sync() -> Result<String, String> {
    if let Some((name, _)) = find_supported_browser() {
        return Ok(format!(
            "{} sudah terdeteksi — tidak perlu auto-update/unduh.",
            name
        ));
    }
    let status = hidden_cmd("winget")
        .args([
            "install",
            "--id",
            "Google.Chrome",
            "-e",
            "--silent",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .output()
        .map_err(|e| format!("Gagal menjalankan winget: {}", e))?;
    if status.status.success() {
        Ok("Google Chrome berhasil dipasang.".into())
    } else {
        Err("Gagal memasang browser otomatis. Pastikan Chrome/Edge/Brave/Chromium tersedia.".into())
    }
}

#[tauri::command]
async fn install_node_lts() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(install_node_lts_sync)
        .await
        .map_err(|e| format!("Task error: {}", e))?
}

#[tauri::command]
async fn install_chrome() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(install_browser_sync)
        .await
        .map_err(|e| format!("Task error: {}", e))?
}

#[tauri::command]
async fn auto_update_prerequisites(app: tauri::AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        refresh_process_path();
        let mut notes = Vec::new();

        if node_major_version() >= 20 {
            let msg = "Node.js LTS sudah sesuai (>= v20) — dilewati.".to_string();
            emit_progress(&app, 1, 50, &msg, &msg);
            notes.push(msg);
        } else {
            emit_progress(&app, 1, 25, "Memasang Node.js LTS…", "Menjalankan winget untuk OpenJS.NodeJS.LTS…");
            match install_node_lts_sync() {
                Ok(m) => {
                    emit_progress(&app, 1, 55, &m, &m);
                    notes.push(m);
                }
                Err(e) => {
                    let msg = format!("Node.js: {}", e);
                    emit_progress(&app, 1, 55, &msg, &msg);
                    notes.push(msg);
                }
            }
            refresh_process_path();
        }

        if let Some((name, _)) = find_supported_browser() {
            let msg = format!("Browser {} terdeteksi — tidak perlu auto-update.", name);
            emit_progress(&app, 1, 100, &msg, &msg);
            notes.push(msg);
        } else {
            emit_progress(&app, 1, 75, "Memasang browser PDF…", "Tidak ada Chromium/Chrome/Edge/Brave, memasang Google Chrome…");
            match install_browser_sync() {
                Ok(m) => {
                    emit_progress(&app, 1, 100, &m, &m);
                    notes.push(m);
                }
                Err(e) => {
                    let msg = format!("Browser: {}", e);
                    emit_progress(&app, 1, 100, &msg, &msg);
                    notes.push(msg);
                }
            }
        }

        remove_setup_shortcuts();
        Ok(notes.join(" | "))
    })
    .await
    .map_err(|e| format!("Task error: {}", e))?
}

#[tauri::command]
async fn run_install(app: tauri::AppHandle, project_dir: String, port: u16) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let proj = Path::new(&project_dir);
        remove_setup_shortcuts();
        refresh_process_path();

        // Step 1: Extract bundle if package.json does not exist yet
        if !proj.join("package.json").exists() {
            let bundle = find_bundled_zip(&app).ok_or_else(|| {
                format!(
                    "package.json tidak ditemukan di {} dan bundle aplikasi tidak tersedia.",
                    project_dir
                )
            })?;
            emit_progress(
                &app,
                2,
                12,
                "Mengekstrak paket eRapor PK…",
                &format!("Mengekstrak berkas aplikasi ke {}…", project_dir),
            );
            fs::create_dir_all(proj)
                .map_err(|e| format!("Gagal membuat folder {}: {}", project_dir, e))?;
            let ps_cmd = format!(
                "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
                bundle.to_string_lossy().replace('\'', "''"),
                proj.to_string_lossy().replace('\'', "''")
            );
            let ex_out = hidden_cmd(&powershell_exe())
                .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_cmd])
                .output()
                .map_err(|e| format!("Gagal mengekstrak paket eRapor PK: {}", e))?;
            if !ex_out.status.success() || !proj.join("package.json").exists() {
                return Err("Ekstraksi paket lengkap eRapor PK gagal.".into());
            }
        }

        // Step 2: Prerequisites — only install if missing!
        if node_major_version() < 20 {
            emit_progress(
                &app,
                2,
                24,
                "Memasang Node.js LTS…",
                "Node.js >= 20 belum ditemukan, memasang secara otomatis di latar belakang…",
            );
            let node_res = install_node_lts_sync()?;
            emit_progress(&app, 2, 30, &node_res, &node_res);
            refresh_process_path();
        } else {
            emit_progress(
                &app,
                2,
                28,
                "Memeriksa prasyarat…",
                "Node.js LTS (>= 20) sudah terpasang — dilewati.",
            );
        }

        let detected_browser = find_supported_browser();
        if let Some((name, _)) = &detected_browser {
            emit_progress(
                &app,
                2,
                34,
                "Browser PDF siap…",
                &format!(
                    "{} terdeteksi — melewati unduh/auto-update Chromium.",
                    name
                ),
            );
        } else {
            emit_progress(
                &app,
                2,
                34,
                "Menyiapkan browser PDF…",
                "Chromium/Chrome/Edge/Brave belum terdeteksi, mencoba pemasangan otomatis…",
            );
            let _ = install_browser_sync();
        }

        // Step 3: Stop any running server on target port silently
        emit_progress(
            &app,
            2,
            40,
            "Menyiapkan ruang kerja…",
            &format!("Memastikan port {} tidak terkunci oleh proses lama…", port),
        );
        stop_port_silent(port);
        std::thread::sleep(Duration::from_millis(400));

        // Step 4: Install npm dependencies silently inside setup box
        emit_progress(
            &app,
            2,
            52,
            "Memasang dependensi aplikasi…",
            "Menjalankan npm ci / npm install di dalam proses setup…",
        );
        let has_lock = proj.join("package-lock.json").exists();
        let npm_args = if has_lock {
            vec!["ci", "--no-audit", "--no-fund"]
        } else {
            vec!["install", "--no-audit", "--no-fund"]
        };
        let dep_out = hidden_cmd("npm.cmd")
            .args(&npm_args)
            .current_dir(proj)
            .output()
            .map_err(|e| format!("Gagal menjalankan npm: {}", e))?;
        if !dep_out.status.success() {
            emit_progress(
                &app,
                2,
                58,
                "Mencoba npm install…",
                "npm ci gagal, mencoba ulang dengan npm install…",
            );
            let fallback = hidden_cmd("npm.cmd")
                .args(["install", "--no-audit", "--no-fund"])
                .current_dir(proj)
                .output()
                .map_err(|e| format!("Gagal npm install: {}", e))?;
            if !fallback.status.success() {
                let stderr = String::from_utf8_lossy(&fallback.stderr);
                return Err(format!("Pemasangan dependensi npm gagal: {}", stderr.trim()));
            }
        }

        // Step 5: Only download Playwright Chromium if NO supported browser is detected!
        if find_supported_browser().is_none() {
            emit_progress(
                &app,
                2,
                68,
                "Mengunduh Chromium PDF…",
                "Tidak ada browser Chromium/Chrome/Edge/Brave, menjalankan playwright install chromium…",
            );
            let _ = hidden_cmd("npx.cmd")
                .args(["playwright", "install", "chromium"])
                .current_dir(proj)
                .output();
        }

        // Step 6: Create .env.local only if missing (preserve existing config & database)
        let env_path = proj.join(".env.local");
        if !env_path.exists() {
            emit_progress(
                &app,
                2,
                74,
                "Menulis konfigurasi awal…",
                "Membuat .env.local (data & database lama tetap aman).",
            );
            let content = format!(
                "PORT={}\r\nAPP_ORIGIN=http://localhost:{}\r\nERAPOR_PUBLIC_URL=http://localhost:{}\r\n",
                port, port, port
            );
            fs::write(&env_path, content)
                .map_err(|e| format!("Gagal membuat .env.local: {}", e))?;
        }

        // Step 7: Production build silently inside setup box
        emit_progress(
            &app,
            2,
            82,
            "Membangun aplikasi produksi…",
            "Menjalankan next build secara senyap (tanpa jendela konsol)…",
        );
        let build_out = hidden_cmd("npm.cmd")
            .args(["run", "build"])
            .current_dir(proj)
            .output()
            .map_err(|e| format!("Gagal menjalankan next build: {}", e))?;
        if !build_out.status.success() {
            let stderr = String::from_utf8_lossy(&build_out.stderr);
            return Err(format!("Build produksi gagal: {}", stderr.trim()));
        }

        // Step 8: Stabilization check
        if !proj.join(".next").join("BUILD_ID").exists() {
            return Err(
                "Cek stabilisasi gagal: berkas build produksi (.next/BUILD_ID) tidak ditemukan."
                    .into(),
            );
        }

        // Step 9: Clean any old setup shortcuts and start server silently in background
        remove_setup_shortcuts();
        emit_progress(
            &app,
            3,
            95,
            "Menjalankan server di latar belakang…",
            &format!("Mengaktifkan eRapor PK di http://localhost:{} tanpa pop-up…", port),
        );
        let bg_note = match start_server_background(&project_dir, port) {
            Ok(true) => format!(" Server aktif di latar belakang (http://localhost:{}).", port),
            Ok(false) => format!(" Server sudah aktif di http://localhost:{}.", port),
            Err(e) => format!(" (Catatan server: {})", e),
        };

        let done_msg = format!(
            "Instalasi eRapor PK v{} selesai & terverifikasi!{}",
            env!("CARGO_PKG_VERSION"),
            bg_note
        );
        emit_progress(&app, 3, 100, &done_msg, &done_msg);
        Ok(done_msg)
    })
    .await
    .map_err(|e| format!("Task error: {}", e))?
}

#[tauri::command]
fn launch_app(project_dir: String, port: Option<u16>) -> Result<(), String> {
    let p = port.unwrap_or(5000);
    let url = format!("http://localhost:{}", p);
    let _ = start_server_background(&project_dir, p)?;
    let _ = hidden_cmd("cmd.exe").args(["/c", "start", "", &url]).spawn();
    Ok(())
}

#[tauri::command]
fn stop_app(port: Option<u16>) -> Result<String, String> {
    let p = port.unwrap_or(5000);
    stop_port_silent(p);
    Ok(format!("Server port {} dihentikan.", p))
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("URL tidak valid.".into());
    }
    let _ = hidden_cmd("cmd.exe")
        .args(["/c", "start", "", &url])
        .spawn()
        .map_err(|e| format!("Gagal membuka tautan: {}", e))?;
    Ok(())
}

fn main() {
    remove_setup_shortcuts();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            check_system,
            install_node_lts,
            install_chrome,
            auto_update_prerequisites,
            run_install,
            launch_app,
            stop_app,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan eRapor PK Setup");
}
