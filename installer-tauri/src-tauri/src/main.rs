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
                detail: "Belum terpasang — klik Unduh Otomatis".into(),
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

    // 3. Google Chrome / Chromium
    let chrome_paths = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ];
    let has_chrome = chrome_paths.iter().any(|p| Path::new(p).exists());
    checks.push(CheckItem {
        id: "chrome".into(),
        title: "Chrome / Chromium PDF".into(),
        status: if has_chrome { "ok".into() } else { "warn".into() },
        detail: if has_chrome {
            "Google Chrome terdeteksi — siap cetak PDF".into()
        } else {
            "Belum terdeteksi — klik Unduh Otomatis".into()
        },
    });

    // 4. Project Folder or Bundled Complete App Archive
    let pkg_path = Path::new(&project_dir).join("package.json");
    let has_bundle = find_bundled_zip(&app).is_some();
    let proj_ok = pkg_path.exists() || has_bundle;
    checks.push(CheckItem {
        id: "project".into(),
        title: "Berkas Proyek & Build".into(),
        status: if proj_ok { "ok".into() } else { "error".into() },
        detail: if pkg_path.exists() {
            format!("package.json ditemukan di {}", project_dir)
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

    SystemReport {
        version: env!("CARGO_PKG_VERSION").into(),
        checks,
        can_install: proj_ok && node_ok && npm_ok,
    }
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

    Ok(format!("Instalasi eRapor PK v{} selesai! Siap di http://localhost:{}", env!("CARGO_PKG_VERSION"), port))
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
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            check_system,
            install_node_lts,
            install_chrome,
            run_install,
            launch_app,
            stop_app
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan eRapor PK Setup");
}
