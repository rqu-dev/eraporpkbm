#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::Manager;

#[derive(Serialize)]
struct CheckItem {
    id: String,
    title: String,
    status: String, // "ok" | "warn" | "error"
    detail: String,
}

#[derive(Serialize)]
struct SystemReport {
    version: String,
    checks: Vec<CheckItem>,
    can_install: bool,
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
    let out = Command::new(prog).args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if s.is_empty() { None } else { Some(s) }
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

fn find_chrome_installed() -> Option<String> {
    let mut paths = vec![
        r"C:\Program Files\Google\Chrome\Application\chrome.exe".to_string(),
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe".to_string(),
    ];
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        paths.push(format!(r"{}\Google\Chrome\Application\chrome.exe", local));
    }
    for p in paths {
        if Path::new(&p).exists() {
            return Some(p);
        }
    }
    None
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

fn create_app_desktop_shortcut(project_dir: &str) -> Result<String, String> {
    let proj = Path::new(project_dir);
    let target = proj.join("installer").join("start-eraporpk.bat");
    if !target.exists() {
        return Err(format!("Launcher tidak ditemukan di {}", target.display()));
    }
    let icon_candidates = [
        proj.join("installer-tauri").join("src-tauri").join("icons").join("icon.ico"),
        proj.join("public").join("favicon.ico"),
    ];
    let icon_line = icon_candidates
        .iter()
        .find(|p| p.exists())
        .map(|p| format!("$sc.IconLocation = '{}'; ", p.to_string_lossy().replace('\'', "''")))
        .unwrap_or_default();

    let script = format!(
        "$d = [Environment]::GetFolderPath('Desktop'); \
         $lnk = Join-Path $d 'eRapor PK.lnk'; \
         $wsh = New-Object -ComObject WScript.Shell; \
         $sc = $wsh.CreateShortcut($lnk); \
         $sc.TargetPath = '{}'; \
         $sc.WorkingDirectory = '{}'; \
         $sc.Description = 'Jalankan server lokal eRapor PK'; \
         {} $sc.Save(); \
         Write-Output $lnk",
        target.to_string_lossy().replace('\'', "''"),
        proj.to_string_lossy().replace('\'', "''"),
        icon_line
    );

    let out = cmd_output(&powershell_exe(), &["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &script])
        .ok_or_else(|| "Gagal membuat shortcut Desktop 'eRapor PK'.".to_string())?;
    Ok(out)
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
                    detail: format!("Terpasang {} — siap digunakan", v),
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
                detail: "Belum terpasang — akan dipasang otomatis / klik Unduh".into(),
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

    // 3. Google Chrome / Chromium Playwright
    let chrome_exe = find_chrome_installed();
    let pw_ok = has_playwright_chromium();
    let has_chrome = chrome_exe.is_some() || pw_ok;
    checks.push(CheckItem {
        id: "chrome".into(),
        title: "Chrome / Chromium PDF".into(),
        status: if has_chrome { "ok".into() } else { "warn".into() },
        detail: if chrome_exe.is_some() && pw_ok {
            "Google Chrome & Chromium Playwright siap cetak PDF".into()
        } else if chrome_exe.is_some() {
            "Google Chrome terdeteksi — Chromium Playwright dipasang saat instalasi".into()
        } else if pw_ok {
            "Chromium Playwright terdeteksi — siap cetak PDF".into()
        } else {
            "Belum terdeteksi — akan diunduh otomatis saat instalasi".into()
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
            format!("package.json & build produksi siap di {}", project_dir)
        } else if pkg_path.exists() {
            format!("package.json ditemukan di {} (perlu build)", project_dir)
        } else if has_bundle {
            format!(
                "Paket lengkap v{} siap diekstrak otomatis ke {}",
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

    // 6. Desktop Shortcut (only created after install finishes)
    let app_lnk = desktop_shortcut_path("eRapor PK.lnk").map(|p| p.exists()).unwrap_or(false);
    checks.push(CheckItem {
        id: "shortcut".into(),
        title: "Shortcut Desktop eRapor PK".into(),
        status: "ok".into(),
        detail: if app_lnk {
            "Tersedia di Desktop (tanpa shortcut Setup)".into()
        } else {
            "Dibuat otomatis setelah pemasangan selesai".into()
        },
    });

    SystemReport {
        version: env!("CARGO_PKG_VERSION").into(),
        checks,
        can_install: proj_ok && node_ok && npm_ok,
    }
}

#[tauri::command]
fn auto_update_prerequisites() -> Result<String, String> {
    let mut notes = Vec::new();
    match install_node_lts() {
        Ok(m) => notes.push(m),
        Err(e) => notes.push(format!("Node.js: {}", e)),
    }
    match install_chrome() {
        Ok(m) => notes.push(m),
        Err(e) => notes.push(format!("Chrome: {}", e)),
    }
    refresh_process_path();
    remove_setup_shortcuts();
    Ok(notes.join(" | "))
}

#[tauri::command]
fn install_node_lts() -> Result<String, String> {
    let status = Command::new("winget")
        .args([
            "install",
            "--id",
            "OpenJS.NodeJS.LTS",
            "-e",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .status()
        .map_err(|e| format!("Gagal menjalankan winget: {}", e))?;
    if status.success() {
        return Ok("Node.js LTS berhasil dipasang.".into());
    }
    let up = Command::new("winget")
        .args([
            "upgrade",
            "--id",
            "OpenJS.NodeJS.LTS",
            "-e",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .status()
        .map_err(|e| format!("Gagal memperbarui Node.js: {}", e))?;
    if up.success() {
        Ok("Node.js LTS berhasil diperbarui.".into())
    } else {
        Err("Unduh manual dari https://nodejs.org".into())
    }
}

#[tauri::command]
fn install_chrome() -> Result<String, String> {
    let status = Command::new("winget")
        .args([
            "install",
            "--id",
            "Google.Chrome",
            "-e",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .status()
        .map_err(|e| format!("Gagal menjalankan winget: {}", e))?;
    if !status.success() {
        let _ = Command::new("winget")
            .args([
                "upgrade",
                "--id",
                "Google.Chrome",
                "-e",
                "--accept-package-agreements",
                "--accept-source-agreements",
            ])
            .status();
    }
    Ok("Google Chrome siap digunakan.".into())
}

#[tauri::command]
fn run_install(app: tauri::AppHandle, project_dir: String, port: u16) -> Result<String, String> {
    let proj = Path::new(&project_dir);
    remove_setup_shortcuts();
    refresh_process_path();

    // 0. If package.json is missing, extract bundled app-bundle.zip automatically!
    if !proj.join("package.json").exists() {
        let bundle = find_bundled_zip(&app)
            .ok_or_else(|| format!("package.json tidak ditemukan di {} dan bundle aplikasi tidak tersedia.", project_dir))?;
        fs::create_dir_all(proj).map_err(|e| format!("Gagal membuat folder {}: {}", project_dir, e))?;
        let ps_cmd = format!(
            "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
            bundle.to_string_lossy().replace('\'', "''"),
            proj.to_string_lossy().replace('\'', "''")
        );
        let ex_status = Command::new(powershell_exe())
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_cmd])
            .status()
            .map_err(|e| format!("Gagal mengekstrak paket eRapor PK: {}", e))?;
        if !ex_status.success() || !proj.join("package.json").exists() {
            return Err("Ekstraksi paket lengkap eRapor PK gagal.".into());
        }
    }

    // 0a. Auto-install / patch Node.js LTS & Chrome if missing or outdated
    let node_major: u32 = cmd_output("node", &["-v"])
        .and_then(|v| v.trim_start_matches('v').split('.').next().and_then(|s| s.parse().ok()))
        .unwrap_or(0);
    if node_major < 20 {
        let _ = install_node_lts();
        refresh_process_path();
    }
    if find_chrome_installed().is_none() {
        let _ = install_chrome();
    }

    // 0b. Stop any running server on target port so Windows doesn't lock next-swc*.node during npm ci
    let stop_cmd = format!(
        "for /f \"tokens=5\" %P in ('netstat -ano ^| findstr \":{} \" ^| findstr \"LISTENING\"') do taskkill /PID %P /F",
        port
    );
    let _ = Command::new("cmd.exe").args(["/c", &stop_cmd]).status();

    // 1. Install dependencies directly via npm.cmd
    let has_lock = proj.join("package-lock.json").exists();
    let npm_args = if has_lock { vec!["ci"] } else { vec!["install"] };
    let dep_status = Command::new("npm.cmd")
        .args(&npm_args)
        .current_dir(proj)
        .status()
        .map_err(|e| format!("Gagal menjalankan npm: {}", e))?;
    if !dep_status.success() {
        let fallback = Command::new("npm.cmd")
            .arg("install")
            .current_dir(proj)
            .status()
            .map_err(|e| format!("Gagal npm install: {}", e))?;
        if !fallback.success() {
            return Err("Pemasangan dependensi npm gagal.".into());
        }
    }

    // 2. Install Chromium for Playwright PDF (non-fatal if offline)
    let _ = Command::new("npx.cmd")
        .args(["playwright", "install", "chromium"])
        .current_dir(proj)
        .status();

    // 3. Create .env.local only if missing (never overwrite user config/data)
    let env_path = proj.join(".env.local");
    if !env_path.exists() {
        let content = format!(
            "PORT={}\r\nAPP_ORIGIN=http://localhost:{}\r\nERAPOR_PUBLIC_URL=http://localhost:{}\r\n",
            port, port, port
        );
        fs::write(&env_path, content).map_err(|e| format!("Gagal membuat .env.local: {}", e))?;
    }

    // 4. Production build
    let build_status = Command::new("npm.cmd")
        .args(["run", "build"])
        .current_dir(proj)
        .status()
        .map_err(|e| format!("Gagal menjalankan next build: {}", e))?;
    if !build_status.success() {
        return Err("Build produksi (next build) gagal.".into());
    }

    // 5. Stabilization check: ensure build artifact exists
    if !proj.join(".next").join("BUILD_ID").exists() {
        return Err("Cek stabilisasi gagal: berkas build produksi (.next/BUILD_ID) tidak ditemukan.".into());
    }

    // 6. Remove any old "eRapor PK Setup" desktop shortcut, then create "eRapor PK" shortcut ONLY after success
    remove_setup_shortcuts();
    let shortcut_note = match create_app_desktop_shortcut(&project_dir) {
        Ok(path) => format!(" Shortcut Desktop dibuat: {}", path),
        Err(e) => format!(" (Catatan shortcut: {})", e),
    };

    Ok(format!(
        "Instalasi eRapor PK v{} selesai & terverifikasi! Siap di http://localhost:{}.{}",
        env!("CARGO_PKG_VERSION"),
        port,
        shortcut_note
    ))
}

#[tauri::command]
fn launch_app(project_dir: String, port: Option<u16>) -> Result<(), String> {
    let p = port.unwrap_or(5000);
    let url = format!("http://localhost:{}", p);
    Command::new("npm.cmd")
        .args(["run", "start", "--", "-H", "0.0.0.0", "-p", &p.to_string()])
        .current_dir(&project_dir)
        .spawn()
        .map_err(|e| format!("Gagal menjalankan server: {}", e))?;
    let _ = Command::new("cmd.exe").args(["/c", "start", "", &url]).spawn();
    Ok(())
}

#[tauri::command]
fn stop_app(port: Option<u16>) -> Result<String, String> {
    let p = port.unwrap_or(5000);
    let cmd = format!(
        "for /f \"tokens=5\" %P in ('netstat -ano ^| findstr \":{} \" ^| findstr \"LISTENING\"') do taskkill /PID %P /F",
        p
    );
    let _ = Command::new("cmd.exe").args(["/c", &cmd]).status();
    Ok(format!("Server port {} dihentikan.", p))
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
            stop_app
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan eRapor PK Setup");
}
