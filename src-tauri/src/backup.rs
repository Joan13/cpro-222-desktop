use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const DB_FILENAME: &str = "assemble.db";
const BACKUPS_DIR_NAME: &str = "backups";
const MAX_AUTO_BACKUPS: usize = 7;

#[derive(Debug, Serialize, Clone)]
pub struct BackupFileInfo {
    pub filename: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_epoch_ms: u64,
}

#[derive(Debug, Serialize)]
pub struct DatabaseInfo {
    pub db_path: String,
    pub db_exists: bool,
    pub db_size_bytes: u64,
    pub backups_dir: String,
    pub backups: Vec<BackupFileInfo>,
}

fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Convert UNIX timestamp (seconds) into (year, month, day, hour, min, sec) in UTC
fn epoch_to_utc_parts(secs: u64) -> (i64, u32, u32, u32, u32, u32) {
    let sec = (secs % 60) as u32;
    let total_mins = secs / 60;
    let min = (total_mins % 60) as u32;
    let total_hours = total_mins / 60;
    let hour = (total_hours % 24) as u32;
    let z = (total_hours / 24) as i64 + 719468;

    // Howard Hinnant's civil-from-days algorithm
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = (if mp < 10 { mp + 3 } else { mp - 9 }) as u32;
    let year = if m <= 2 { y + 1 } else { y };
    (year, m, d, hour, min, sec)
}

fn resolve_paths(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {}", e))?;
    let db_path = data_dir.join(DB_FILENAME);
    let backups_dir = data_dir.join(BACKUPS_DIR_NAME);
    Ok((db_path, backups_dir))
}

fn list_backups_in_dir(backups_dir: &Path) -> Vec<BackupFileInfo> {
    let mut items = Vec::new();
    let Ok(entries) = fs::read_dir(backups_dir) else {
        return items;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.ends_with(".db") {
            continue;
        }
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let modified_epoch_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        items.push(BackupFileInfo {
            filename: name.to_string(),
            path: path.to_string_lossy().to_string(),
            size_bytes: meta.len(),
            modified_epoch_ms,
        });
    }

    // Newest first
    items.sort_by(|a, b| b.modified_epoch_ms.cmp(&a.modified_epoch_ms));
    items
}

fn rotate_auto_backups(backups_dir: &Path) {
    let mut auto_files: Vec<BackupFileInfo> = list_backups_in_dir(backups_dir)
        .into_iter()
        .filter(|b| b.filename.starts_with("assemble-auto-"))
        .collect();

    if auto_files.len() > MAX_AUTO_BACKUPS {
        for old in auto_files.drain(MAX_AUTO_BACKUPS..) {
            let _ = fs::remove_file(&old.path);
        }
    }
}

/// Runs once at startup: creates today's automatic backup of `assemble.db`
/// if it doesn't exist yet, and enforces a 7-day rotation.
pub fn run_daily_auto_backup(app: &AppHandle) {
    let Ok((db_path, backups_dir)) = resolve_paths(app) else {
        return;
    };
    if !db_path.exists() {
        return;
    }
    if fs::create_dir_all(&backups_dir).is_err() {
        return;
    }

    let (y, m, d, _, _, _) = epoch_to_utc_parts(now_epoch_secs());
    let daily_name = format!("assemble-auto-{:04}-{:02}-{:02}.db", y, m, d);
    let dest = backups_dir.join(daily_name);
    if !dest.exists() {
        let _ = fs::copy(&db_path, &dest);
    }
    rotate_auto_backups(&backups_dir);
}

#[tauri::command]
pub fn get_database_info(app: AppHandle) -> Result<DatabaseInfo, String> {
    let (db_path, backups_dir) = resolve_paths(&app)?;
    let _ = fs::create_dir_all(&backups_dir);

    let (db_exists, db_size_bytes) = match fs::metadata(&db_path) {
        Ok(m) => (true, m.len()),
        Err(_) => (false, 0),
    };

    let backups = list_backups_in_dir(&backups_dir);

    Ok(DatabaseInfo {
        db_path: db_path.to_string_lossy().to_string(),
        db_exists,
        db_size_bytes,
        backups_dir: backups_dir.to_string_lossy().to_string(),
        backups,
    })
}

#[tauri::command]
pub fn create_database_backup(
    app: AppHandle,
    label: Option<String>,
) -> Result<BackupFileInfo, String> {
    let (db_path, backups_dir) = resolve_paths(&app)?;
    if !db_path.exists() {
        return Err("assemble.db does not exist yet".to_string());
    }
    fs::create_dir_all(&backups_dir)
        .map_err(|e| format!("Failed creating backups folder: {}", e))?;

    let (y, m, d, hh, mm, ss) = epoch_to_utc_parts(now_epoch_secs());
    let safe_label = label
        .unwrap_or_else(|| "manual".to_string())
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(20)
        .collect::<String>();
    let prefix = if safe_label.is_empty() {
        "manual".to_string()
    } else {
        safe_label
    };
    let filename = format!(
        "assemble-{}-{:04}{:02}{:02}-{:02}{:02}{:02}.db",
        prefix, y, m, d, hh, mm, ss
    );
    let dest = backups_dir.join(&filename);
    fs::copy(&db_path, &dest).map_err(|e| format!("Backup copy failed: {}", e))?;

    let meta = fs::metadata(&dest).map_err(|e| format!("Failed reading backup metadata: {}", e))?;
    let modified_epoch_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    Ok(BackupFileInfo {
        filename,
        path: dest.to_string_lossy().to_string(),
        size_bytes: meta.len(),
        modified_epoch_ms,
    })
}

#[tauri::command]
pub fn restore_database_backup(app: AppHandle, filename: String) -> Result<String, String> {
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return Err("Invalid backup filename".to_string());
    }

    let (db_path, backups_dir) = resolve_paths(&app)?;
    let source = backups_dir.join(&filename);
    if !source.exists() {
        return Err("Backup file not found".to_string());
    }

    // Create a safety pre-restore snapshot first
    if db_path.exists() {
        let (y, m, d, hh, mm, ss) = epoch_to_utc_parts(now_epoch_secs());
        let safety_name = format!(
            "assemble-pre-restore-{:04}{:02}{:02}-{:02}{:02}{:02}.db",
            y, m, d, hh, mm, ss
        );
        let _ = fs::copy(&db_path, backups_dir.join(safety_name));
    }

    // Remove WAL/SHM sidecar files if present so SQLite opens the restored DB cleanly
    let wal_path = db_path.with_extension("db-wal");
    let shm_path = db_path.with_extension("db-shm");
    let _ = fs::remove_file(wal_path);
    let _ = fs::remove_file(shm_path);

    fs::copy(&source, &db_path).map_err(|e| format!("Restore copy failed: {}", e))?;
    Ok(format!("Restored {}", filename))
}

#[tauri::command]
pub fn delete_database_backup(app: AppHandle, filename: String) -> Result<(), String> {
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return Err("Invalid backup filename".to_string());
    }
    let (_, backups_dir) = resolve_paths(&app)?;
    let target = backups_dir.join(&filename);
    if target.exists() {
        fs::remove_file(&target).map_err(|e| format!("Failed deleting backup: {}", e))?;
    }
    Ok(())
}

/// Saves a UTF-8 CSV file into the user's Downloads folder (falling back to Documents/Desktop)
/// and reveals it in the OS file manager so Tauri WebView downloads work reliably on macOS,
/// Windows, and Linux.
#[tauri::command]
pub fn export_csv_file(
    app: AppHandle,
    filename: String,
    content: String,
) -> Result<String, String> {
    let safe_name: String = filename
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .collect();
    let final_name = if safe_name.is_empty() || safe_name.contains("..") {
        "yambi-report.csv".to_string()
    } else if safe_name.ends_with(".csv") {
        safe_name
    } else {
        format!("{}.csv", safe_name)
    };

    let target_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().desktop_dir())
        .map_err(|e| format!("Failed resolving export directory: {}", e))?;

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed creating export directory: {}", e))?;

    let dest = target_dir.join(&final_name);
    fs::write(&dest, content.as_bytes())
        .map_err(|e| format!("Failed writing CSV file: {}", e))?;

    let dest_str = dest.to_string_lossy().to_string();

    // Reveal the exported file in Finder / Explorer / File Manager
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .args(["-R", &dest_str])
            .spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(format!("/select,{}", dest_str))
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(target_dir.to_string_lossy().to_string())
            .spawn();
    }

    Ok(dest_str)
}

/// Minimal standard-library base64 decoder (avoids adding external Cargo crates).
fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut table = [255u8; 256];
    for (i, b) in b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
        .iter()
        .enumerate()
    {
        table[*b as usize] = i as u8;
    }

    let cleaned: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if cleaned.len() % 4 != 0 {
        return Err("Invalid base64 length".to_string());
    }

    let mut out = Vec::with_capacity((cleaned.len() / 4) * 3);
    for chunk in cleaned.chunks(4) {
        let a = table[chunk[0] as usize];
        let b = table[chunk[1] as usize];
        if a == 255 || b == 255 {
            return Err("Invalid base64 character".to_string());
        }
        out.push((a << 2) | (b >> 4));

        if chunk[2] != b'=' {
            let c = table[chunk[2] as usize];
            if c == 255 {
                return Err("Invalid base64 character".to_string());
            }
            out.push((b << 4) | (c >> 2));
            if chunk[3] != b'=' {
                let d = table[chunk[3] as usize];
                if d == 255 {
                    return Err("Invalid base64 character".to_string());
                }
                out.push((c << 6) | d);
            }
        }
    }
    Ok(out)
}

/// Saves a base64-encoded binary file (PNG, JPEG, etc.) into the user's Downloads folder
/// and reveals it in Finder / Explorer.
#[tauri::command]
pub fn export_binary_file(
    app: AppHandle,
    filename: String,
    base64_content: String,
) -> Result<String, String> {
    let safe_name: String = filename
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .collect();
    let final_name = if safe_name.is_empty() || safe_name.contains("..") {
        "yambi-catalog.png".to_string()
    } else {
        safe_name
    };

    let bytes = decode_base64(&base64_content)?;

    let target_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().desktop_dir())
        .map_err(|e| format!("Failed resolving export directory: {}", e))?;

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed creating export directory: {}", e))?;

    let dest = target_dir.join(&final_name);
    fs::write(&dest, &bytes)
        .map_err(|e| format!("Failed writing exported file: {}", e))?;

    let dest_str = dest.to_string_lossy().to_string();

    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .args(["-R", &dest_str])
            .spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(format!("/select,{}", dest_str))
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(target_dir.to_string_lossy().to_string())
            .spawn();
    }

    Ok(dest_str)
}

/// Minimal standard-library base64 encoder.
fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] =
        b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0];
        let b1 = if chunk.len() > 1 { chunk[1] } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] } else { 0 };

        out.push(TABLE[(b0 >> 2) as usize] as char);
        out.push(TABLE[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(b2 & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

/// Downloads a remote image (http/https) natively outside WebView CORS restrictions
/// and returns a `data:<mime>;base64,...` URL so HTML-to-PNG/JPEG exports include every photo cleanly.
#[tauri::command]
pub fn fetch_remote_image_data_url(url: String) -> Result<String, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("Unsupported image URL scheme".to_string());
    }

    let output = std::process::Command::new("curl")
        .args(["-fsSL", "--max-time", "10", trimmed])
        .output()
        .map_err(|e| format!("Failed invoking curl: {}", e))?;

    if !output.status.success() || output.stdout.is_empty() {
        return Err("Failed fetching remote image".to_string());
    }

    let bytes = &output.stdout;
    let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else if bytes.starts_with(b"RIFF") && bytes.len() > 12 && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else {
        "image/jpeg"
    };

    Ok(format!("data:{};base64,{}", mime, encode_base64(bytes)))
}
