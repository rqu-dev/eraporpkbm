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
    step: u8,
    percent: u8,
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

fn bundled_node_dir(project_dir: &str) -> Option<PathBuf> {
    let dir = Path::new(project_dir).join("runtime").join("node");
    if dir.join("node.exe").exists() {
        Some(dir)
    } else {
        None
    }
}

fn node_exe_for(project_dir: &str) -> String {
    if let Some(dir) = bundled_node_dir(project_dir) {
        return dir.join("node.exe").to_string_lossy().to_string();
    }
    "node".into()
}

fn npm_cmd_for(project_dir: &str) -> String {
    if let Some(dir) = bundled_node_dir(project_dir) {
        let p = dir.join("npm.cmd");
        if p.exists() {
            return p.to_string_lossy().to_string();
        }
    }
    "npm.cmd".into()
}

fn npx_cmd_for(project_dir: &str) -> String {
    if let Some(dir) = bundled_node_dir(project_dir) {
        let p = dir.join("npx.cmd");
        if p.exists() {
            return p.to_string_lossy().to_string();
        }
    }
    "npx.cmd".into()
}

fn prepend_bundled_node_to_path(project_dir: &str) {
    if let Some(dir) = bundled_node_dir(project_dir) {
        let cur = std::env::var("PATH").unwrap_or_default();
        let dir_s = dir.to_string_lossy();
        if !cur.to_lowercase().contains(&dir_s.to_lowercase()) {
            std::env::set_var("PATH", format!("{};{}", dir_s, cur));
        }
    }
}

fn node_major_version(project_dir: &str) -> u32 {
    let exe = node_exe_for(project_dir);
    cmd_output(&exe, &["-v"])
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

fn desktop_dir() -> Option<PathBuf> {
    let ps = powershell_exe();
    let d = cmd_output(
        &ps,
        &[
            "-NoProfile",
            "-Command",
            "[Environment]::GetFolderPath('Desktop')",
        ],
    )?;
    if d.is_empty() {
        None
    } else {
        Some(PathBuf::from(d))
    }
}

fn remove_setup_shortcuts() {
    if let Some(desktop) = desktop_dir() {
        for name in ["eRapor PK Setup.lnk", "eRapor.PK.Setup.lnk"] {
            let _ = fs::remove_file(desktop.join(name));
        }
    }
}

fn create_desktop_outputs(project_dir: &str, port: u16) -> Result<String, String> {
    let desktop = desktop_dir().ok_or_else(|| "Folder Desktop tidak ditemukan.".to_string())?;
    let proj = Path::new(project_dir);
    let vbs = proj.join("installer").join("start-eraporpk.vbs");
    let bat = proj.join("installer").join("start-eraporpk.bat");
    let stop_bat = proj.join("installer").join("stop-eraporpk.bat");
    let icon = proj.join("installer").join("icon.ico");
    let icon_fallback = proj
        .join("installer-tauri")
        .join("src-tauri")
        .join("icons")
        .join("icon.ico");
    let chosen_icon = if icon.exists() {
        Some(icon)
    } else if icon_fallback.exists() {
        Some(icon_fallback)
    } else {
        None
    };

    let (target_path, target_args) = if vbs.exists() {
        let wscript = std::env::var("SystemRoot")
            .map(|r| format!(r"{}\System32\wscript.exe", r))
            .unwrap_or_else(|_| "wscript.exe".into());
        (
            wscript,
            format!("//nologo \"{}\"", vbs.to_string_lossy().replace('\'', "''")),
        )
    } else {
        (bat.to_string_lossy().to_string(), String::new())
    };

    let icon_line = chosen_icon
        .map(|p| {
            format!(
                "$sc.IconLocation = '{}'; ",
                p.to_string_lossy().replace('\'', "''")
            )
        })
        .unwrap_or_default();

    let args_line = if target_args.is_empty() {
        String::new()
    } else {
        format!("$sc.Arguments = '{}'; ", target_args)
    };

    let lnk_path = desktop.join("eRapor PK.lnk");
    let ps_script = format!(
        "$wsh = New-Object -ComObject WScript.Shell; \
         $sc = $wsh.CreateShortcut('{}'); \
         $sc.TargetPath = '{}'; \
         {} \
         $sc.WorkingDirectory = '{}'; \
         $sc.Description = 'Buka eRapor PK (berjalan di latar belakang)'; \
         {} \
         $sc.Save();",
        lnk_path.to_string_lossy().replace('\'', "''"),
        target_path.replace('\'', "''"),
        args_line,
        proj.to_string_lossy().replace('\'', "''"),
        icon_line
    );

    let _ = cmd_output(
        &powershell_exe(),
        &["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_script],
    )
    .ok_or_else(|| "Gagal membuat shortcut Desktop 'eRapor PK'.".to_string())?;

    let node_mode = if bundled_node_dir(project_dir).is_some() {
        "Built-in (runtime\\node)"
    } else {
        "Sistem"
    };
    let readme_path = desktop.join("README-eRaporPK.txt");
    let readme_content = format!(
        "============================================================\r\n\
         \x20 eRapor PK v{} — Pendidikan Kesetaraan (PKBM)\r\n\
         ============================================================\r\n\r\n\
         ALAMAT AKSES APLIKASI\r\n\
         \x20 http://localhost:{}\r\n\r\n\
         CARA MENJALANKAN\r\n\
         \x20 Klik ganda shortcut 'eRapor PK' di Desktop.\r\n\
         \x20 Server berjalan otomatis di latar belakang tanpa pop-up.\r\n\r\n\
         CARA MENGHENTIKAN SERVER\r\n\
         \x20 Jalankan: {}\r\n\r\n\
         LOKASI INSTALASI & DATA\r\n\
         \x20 Folder aplikasi : {}\r\n\
         \x20 Database SQLite : {}\\data\\\r\n\
         \x20 Konfigurasi     : {}\\.env.local\r\n\
         \x20 Node.js runtime : {}\r\n\r\n\
         BACKUP & KEAMANAN DATA\r\n\
         \x20 Simpan salinan folder data\\ dan file .env.local secara berkala.\r\n\
         \x20 Pembaruan aplikasi TIDAK menghapus atau menimpa data lama.\r\n\r\n\
         CETAK PDF\r\n\
         \x20 Mendukung Chromium, Google Chrome, Microsoft Edge, dan Brave.\r\n\r\n\
         DEVELOPER & DOKUMENTASI\r\n\
         \x20 {}\r\n\
         \x20 Panduan lengkap: http://localhost:{}/panduan\r\n",
        env!("CARGO_PKG_VERSION"),
        port,
        stop_bat.display(),
        project_dir,
        project_dir,
        project_dir,
        node_mode,
        DEVELOPER_URL,
        port
    );
    fs::write(&readme_path, readme_content)
        .map_err(|e| format!("Gagal membuat README-eRaporPK.txt: {}", e))?;

    // Daftarkan ke Start Menu dan Windows Apps (Installed Apps) dengan Uninstaller
    let uninst_ps = proj.join("installer").join("uninstall-eraporpk.ps1");
    if uninst_ps.exists() {
        let ps_exe = powershell_exe();
        let reg_script = format!(
            "$smDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'eRapor PK'; \
             if (-not (Test-Path $smDir)) {{ New-Item -ItemType Directory -Path $smDir -Force | Out-Null }}; \
             $wsh = New-Object -ComObject WScript.Shell; \
             $scUn = $wsh.CreateShortcut((Join-Path $smDir 'Uninstall eRapor PK.lnk')); \
             $scUn.TargetPath = '{}'; \
             $scUn.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File \"{}\"'; \
             $scUn.WorkingDirectory = '{}'; \
             $scUn.Description = 'Hapus instalasi eRapor PK'; \
             $scUn.Save(); \
             $reg = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\eRaporPK'; \
             New-Item -Path $reg -Force | Out-Null; \
             Set-ItemProperty -Path $reg -Name 'DisplayName' -Value 'eRapor PK'; \
             Set-ItemProperty -Path $reg -Name 'DisplayVersion' -Value '{}'; \
             Set-ItemProperty -Path $reg -Name 'Publisher' -Value 'rqu-dev (Pendidikan Kesetaraan)'; \
             Set-ItemProperty -Path $reg -Name 'InstallLocation' -Value '{}'; \
             Set-ItemProperty -Path $reg -Name 'UninstallString' -Value '\"{}\" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File \"{}\"'; \
             Set-ItemProperty -Path $reg -Name 'QuietUninstallString' -Value '\"{}\" -NoProfile -ExecutionPolicy Bypass -File \"{}\" -Silent'; \
             Set-ItemProperty -Path $reg -Name 'URLInfoAbout' -Value '{}'; \
             Set-ItemProperty -Path $reg -Name 'NoModify' -Value 1 -Type DWord; \
             Set-ItemProperty -Path $reg -Name 'NoRepair' -Value 1 -Type DWord;",
            ps_exe.replace('\'', "''"),
            uninst_ps.to_string_lossy().replace('\'', "''"),
            proj.to_string_lossy().replace('\'', "''"),
            env!("CARGO_PKG_VERSION"),
            proj.to_string_lossy().replace('\'', "''"),
            ps_exe.replace('\'', "''"),
            uninst_ps.to_string_lossy().replace('\'', "''"),
            ps_exe.replace('\'', "''"),
            uninst_ps.to_string_lossy().replace('\'', "''"),
            DEVELOPER_URL
        );
        let _ = cmd_output(
            &ps_exe,
            &["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &reg_script],
        );
    }

    Ok(format!(
        "Shortcut '{}', '{}', dan Uninstaller Windows Apps telah dibuat.",
        lnk_path.file_name().unwrap_or_default().to_string_lossy(),
        readme_path.file_name().unwrap_or_default().to_string_lossy()
    ))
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
        return Ok(false);
    }

    prepend_bundled_node_to_path(project_dir);
    let proj = Path::new(project_dir);
    let next_bin = proj
        .join("node_modules")
        .join("next")
        .join("dist")
        .join("bin")
        .join("next");

    if next_bin.exists() {
        let node_bin = node_exe_for(project_dir);
        hidden_cmd(&node_bin)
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
        let npm = npm_cmd_for(project_dir);
        hidden_cmd(&npm)
            .args(["run", "start"])
            .current_dir(proj)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan npm start: {}", e))?;
    }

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
    prepend_bundled_node_to_path(&project_dir);
    let mut checks = Vec::new();

    // 1. Node.js Runtime (Built-in or System)
    let has_bundle = find_bundled_zip(&app).is_some();
    let has_bundled_node = bundled_node_dir(&project_dir).is_some();
    let node_ver = cmd_output(&node_exe_for(&project_dir), &["-v"]);
    let node_ok = if has_bundled_node {
        checks.push(CheckItem {
            id: "node".into(),
            title: "Runtime Node.js Built-in".into(),
            status: "ok".into(),
            detail: format!(
                "Node.js {} bawaan siap digunakan (tanpa instalasi terpisah)",
                node_ver.unwrap_or_default()
            ),
        });
        true
    } else if let Some(v) = &node_ver {
        let major: u32 = v
            .trim_start_matches('v')
            .split('.')
            .next()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0);
        if major >= 20 {
            checks.push(CheckItem {
                id: "node".into(),
                title: "Runtime Node.js LTS (>= 20)".into(),
                status: "ok".into(),
                detail: format!("Terpasang {} — tidak perlu auto-update", v),
            });
            true
        } else {
            checks.push(CheckItem {
                id: "node".into(),
                title: "Runtime Node.js LTS (>= 20)".into(),
                status: "warn".into(),
                detail: format!("Terpasang {} — paket menyertakan Node.js built-in", v),
            });
            has_bundle
        }
    } else if has_bundle {
        checks.push(CheckItem {
            id: "node".into(),
            title: "Runtime Node.js Built-in".into(),
            status: "ok".into(),
            detail: "Tersedia di dalam paket instalasi (diekstrak otomatis)".into(),
        });
        true
    } else {
        checks.push(CheckItem {
            id: "node".into(),
            title: "Runtime Node.js LTS (>= 20)".into(),
            status: "error".into(),
            detail: "Belum terpasang — klik Pasang atau gunakan paket lengkap".into(),
        });
        false
    };

    // 2. Browser PDF: Chromium / Chrome / Edge / Brave
    let browser = find_supported_browser();
    checks.push(CheckItem {
        id: "chrome".into(),
        title: "Browser PDF (Chromium / Chrome / Edge / Brave)".into(),
        status: if browser.is_some() {
            "ok".into()
        } else {
            "warn".into()
        },
        detail: match browser {
            Some((name, _)) => format!("{} terdeteksi — tidak perlu auto-update/unduh", name),
            None => "Belum terdeteksi — akan diunduh otomatis saat instalasi".into(),
        },
    });

    // 3. Project Folder or Bundled Complete App Archive
    let pkg_path = Path::new(&project_dir).join("package.json");
    let build_id = Path::new(&project_dir).join(".next").join("BUILD_ID");
    let proj_ok = pkg_path.exists() || has_bundle;
    checks.push(CheckItem {
        id: "project".into(),
        title: "Berkas Proyek & Build".into(),
        status: if proj_ok {
            "ok".into()
        } else {
            "error".into()
        },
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

    // 4. Database safety
    let data_exists = Path::new(&project_dir).join("data").exists();
    checks.push(CheckItem {
        id: "data".into(),
        title: "Keamanan Database & Data Lama".into(),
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
        can_install: proj_ok && node_ok,
    }
}

fn install_node_lts_sync(project_dir: &str) -> Result<String, String> {
    if node_major_version(project_dir) >= 20 {
        return Ok("Node.js LTS sudah tersedia (>= v20) — dilewati.".into());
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
    Err("Unduh manual dari https://nodejs.org".into())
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
async fn install_node_lts(project_dir: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || install_node_lts_sync(&project_dir))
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
async fn run_install(app: tauri::AppHandle, project_dir: String, port: u16) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let proj = Path::new(&project_dir);
        remove_setup_shortcuts();
        refresh_process_path();

        // 1. Extract bundle (including built-in Node.js runtime) if missing
        if !proj.join("package.json").exists() || !proj.join("runtime").join("node").join("node.exe").exists() {
            if let Some(bundle) = find_bundled_zip(&app) {
                emit_progress(
                    &app,
                    4,
                    12,
                    "Mengekstrak paket lengkap eRapor PK…",
                    &format!("Mengekstrak berkas aplikasi & Node.js built-in ke {}…", project_dir),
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
            } else if !proj.join("package.json").exists() {
                return Err(format!(
                    "package.json tidak ditemukan di {} dan bundle aplikasi tidak tersedia.",
                    project_dir
                ));
            }
        }

        prepend_bundled_node_to_path(&project_dir);

        // 2. Check Node.js (prefer built-in!)
        if node_major_version(&project_dir) < 20 {
            emit_progress(
                &app,
                4,
                26,
                "Menyiapkan Node.js LTS…",
                "Node.js >= 20 belum ditemukan, memasang secara otomatis…",
            );
            let node_res = install_node_lts_sync(&project_dir)?;
            emit_progress(&app, 4, 30, &node_res, &node_res);
            refresh_process_path();
        } else {
            let label = if bundled_node_dir(&project_dir).is_some() {
                "Menggunakan Node.js built-in dari paket instalasi."
            } else {
                "Node.js LTS (>= 20) sudah terpasang — dilewati."
            };
            emit_progress(&app, 4, 28, "Runtime Node.js siap…", label);
        }

        // 3. Browser PDF check — NEVER auto-update if already detected
        if let Some((name, _)) = find_supported_browser() {
            emit_progress(
                &app,
                4,
                34,
                "Browser PDF siap…",
                &format!("{} terdeteksi — melewati unduh/auto-update Chromium.", name),
            );
        } else {
            emit_progress(
                &app,
                4,
                34,
                "Menyiapkan browser PDF…",
                "Chromium/Chrome/Edge/Brave belum terdeteksi, mencoba pemasangan…",
            );
            let _ = install_browser_sync();
        }

        // 4. Stop old process on target port silently
        emit_progress(
            &app,
            4,
            40,
            "Menyiapkan ruang kerja…",
            &format!("Memastikan port {} tidak terkunci…", port),
        );
        stop_port_silent(port);
        std::thread::sleep(Duration::from_millis(400));

        // 5. Install npm dependencies silently
        emit_progress(
            &app,
            4,
            52,
            "Memasang dependensi aplikasi…",
            "Menjalankan instalasi dependensi secara senyap di dalam setup…",
        );
        let npm = npm_cmd_for(&project_dir);
        let has_lock = proj.join("package-lock.json").exists();
        let npm_args = if has_lock {
            vec!["ci", "--no-audit", "--no-fund"]
        } else {
            vec!["install", "--no-audit", "--no-fund"]
        };
        let dep_out = hidden_cmd(&npm)
            .args(&npm_args)
            .current_dir(proj)
            .output()
            .map_err(|e| format!("Gagal menjalankan npm: {}", e))?;
        if !dep_out.status.success() {
            emit_progress(
                &app,
                4,
                58,
                "Mencoba npm install…",
                "npm ci gagal, mencoba ulang dengan npm install…",
            );
            let fallback = hidden_cmd(&npm)
                .args(["install", "--no-audit", "--no-fund"])
                .current_dir(proj)
                .output()
                .map_err(|e| format!("Gagal npm install: {}", e))?;
            if !fallback.status.success() {
                let stderr = String::from_utf8_lossy(&fallback.stderr);
                return Err(format!("Pemasangan dependensi npm gagal: {}", stderr.trim()));
            }
        }

        // 6. Only download Playwright Chromium if NO supported browser is detected
        if find_supported_browser().is_none() {
            emit_progress(
                &app,
                4,
                68,
                "Mengunduh Chromium PDF…",
                "Menjalankan playwright install chromium…",
            );
            let npx = npx_cmd_for(&project_dir);
            let _ = hidden_cmd(&npx)
                .args(["playwright", "install", "chromium"])
                .current_dir(proj)
                .output();
        }

        // 7. Create .env.local only if missing
        let env_path = proj.join(".env.local");
        if !env_path.exists() {
            emit_progress(
                &app,
                4,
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

        // 8. Production build (skip if pre-built .next/BUILD_ID already came from the unified bundle)
        if !proj.join(".next").join("BUILD_ID").exists() {
            emit_progress(
                &app,
                4,
                82,
                "Membangun aplikasi produksi…",
                "Menjalankan next build secara senyap (tanpa pop-up)…",
            );
            let build_out = hidden_cmd(&npm)
                .args(["run", "build"])
                .current_dir(proj)
                .output()
                .map_err(|e| format!("Gagal menjalankan next build: {}", e))?;
            if !build_out.status.success() {
                let stderr = String::from_utf8_lossy(&build_out.stderr);
                return Err(format!("Build produksi gagal: {}", stderr.trim()));
            }
        } else {
            emit_progress(
                &app,
                4,
                85,
                "Build produksi sudah siap…",
                "Menggunakan .next/BUILD_ID dari paket lengkap (tanpa build ulang).",
            );
        }

        // 9. Stabilization check
        if !proj.join(".next").join("BUILD_ID").exists() {
            return Err("Cek stabilisasi gagal: berkas .next/BUILD_ID tidak ditemukan.".into());
        }

        // 10. Start server silently in background
        emit_progress(
            &app,
            4,
            92,
            "Menjalankan server di latar belakang…",
            &format!("Mengaktifkan eRapor PK di http://localhost:{}…", port),
        );
        let _ = start_server_background(&project_dir, port);

        // 11. AFTER server is running, create Desktop shortcut 'eRapor PK' and README-eRaporPK.txt
        emit_progress(
            &app,
            4,
            97,
            "Membuat shortcut & README di Desktop…",
            "Menyimpan shortcut 'eRapor PK' dan README-eRaporPK.txt di Desktop…",
        );
        let desk_note = create_desktop_outputs(&project_dir, port)
            .unwrap_or_else(|e| format!("Catatan Desktop: {}", e));

        let done_msg = format!(
            "Instalasi eRapor PK v{} selesai! Server aktif di http://localhost:{}. {}",
            env!("CARGO_PKG_VERSION"),
            port,
            desk_note
        );
        emit_progress(&app, 5, 100, &done_msg, &done_msg);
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
            run_install,
            launch_app,
            stop_app,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan eRapor PK Setup");
}
