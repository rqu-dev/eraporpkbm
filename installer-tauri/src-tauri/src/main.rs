#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::path::Path;
use std::process::Command;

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

fn cmd_output(prog: &str, args: &[&str]) -> Option<String> {
    let out = Command::new(prog).args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if s.is_empty() { None } else { Some(s) }
}

#[tauri::command]
fn check_system(project_dir: String) -> SystemReport {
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
                detail: "Belum terpasang — klik Unduh / Perbarui".into(),
            });
            false
        }
    };

    // 2. Google Chrome / Chromium
    let chrome_paths = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ];
    let has_chrome = chrome_paths.iter().any(|p| Path::new(p).exists());
    if has_chrome {
        checks.push(CheckItem {
            id: "chrome".into(),
            title: "Chrome / Chromium PDF".into(),
            status: "ok".into(),
            detail: "Google Chrome terdeteksi — siap cetak PDF".into(),
        });
    } else {
        checks.push(CheckItem {
            id: "chrome".into(),
            title: "Chrome / Chromium PDF".into(),
            status: "warn".into(),
            detail: "Belum terdeteksi — klik Unduh / Perbarui".into(),
        });
    }

    // 3. Project Folder
    let pkg_path = Path::new(&project_dir).join("package.json");
    let proj_ok = pkg_path.exists();
    checks.push(CheckItem {
        id: "project".into(),
        title: "Berkas Proyek & Build".into(),
        status: if proj_ok { "ok".into() } else { "error".into() },
        detail: if proj_ok {
            format!("package.json ditemukan di {}", project_dir)
        } else {
            format!("package.json tidak ditemukan di {}", project_dir)
        },
    });

    // 4. Database safety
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
        can_install: proj_ok && node_ok,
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
        Ok("Node.js LTS berhasil dipasang / diperbarui.".into())
    } else {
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
    if status.success() {
        Ok("Google Chrome berhasil dipasang.".into())
    } else {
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
        Ok("Proses pembaruan Google Chrome selesai.".into())
    }
}

#[tauri::command]
fn run_install(project_dir: String, port: u16) -> Result<String, String> {
    let script = Path::new(&project_dir)
        .join("installer")
        .join("install-windows.ps1");
    if !script.exists() {
        return Err("Berkas installer\\install-windows.ps1 tidak ditemukan.".into());
    }
    let status = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            script.to_string_lossy().as_ref(),
            "-Port",
            &port.to_string(),
        ])
        .current_dir(&project_dir)
        .status()
        .map_err(|e| format!("Gagal menjalankan installer: {}", e))?;
    if status.success() {
        Ok(format!("Instalasi selesai! Siap di http://localhost:{}", port))
    } else {
        Err(format!("Instalasi berhenti dengan kode {:?}", status.code()))
    }
}

#[tauri::command]
fn launch_app(project_dir: String) -> Result<(), String> {
    let bat = Path::new(&project_dir)
        .join("installer")
        .join("start-eraporpk.bat");
    Command::new("cmd.exe")
        .args(["/c", "start", "", bat.to_string_lossy().as_ref()])
        .current_dir(&project_dir)
        .spawn()
        .map_err(|e| format!("Gagal membuka aplikasi: {}", e))?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            check_system,
            install_node_lts,
            install_chrome,
            run_install,
            launch_app
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan eRapor PK Setup");
}
