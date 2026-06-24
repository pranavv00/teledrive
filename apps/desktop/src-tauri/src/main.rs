// TeleDrive Desktop — Main Rust Entry Point
// Configures Tauri app with system tray, IPC commands, plugins, and file sync engine.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod tray;

use tauri::Manager;

#[tauri::command]
fn get_platform() -> String {
    std::env::consts::OS.to_string()
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
fn get_default_sync_path() -> Result<String, String> {
    let home = dirs::home_dir().ok_or("Could not determine home directory")?;
    let sync_path = home.join("TeleDrive");
    Ok(sync_path.to_string_lossy().to_string())
}

#[tauri::command]
async fn calculate_file_checksum(path: String) -> Result<String, String> {
    use sha2::{Sha256, Digest};
    use tokio::io::AsyncReadExt;

    let mut file = tokio::fs::File::open(&path)
        .await
        .map_err(|e| format!("Failed to open file: {}", e))?;

    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 8192];

    loop {
        let bytes_read = file
            .read(&mut buffer)
            .await
            .map_err(|e| format!("Failed to read file: {}", e))?;

        if bytes_read == 0 {
            break;
        }

        hasher.update(&buffer[..bytes_read]);
    }

    let hash = hasher.finalize();
    Ok(format!("{:x}", hash))
}

#[tauri::command]
async fn get_file_metadata(path: String) -> Result<serde_json::Value, String> {
    let metadata = tokio::fs::metadata(&path)
        .await
        .map_err(|e| format!("Failed to get metadata: {}", e))?;

    Ok(serde_json::json!({
        "size": metadata.len(),
        "isFile": metadata.is_file(),
        "isDir": metadata.is_dir(),
        "modified": metadata.modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs()),
    }))
}

fn main() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![
            get_platform,
            get_app_version,
            get_default_sync_path,
            calculate_file_checksum,
            get_file_metadata,
        ])
        .setup(|app| {
            // Create system tray
            tray::create_tray(app.handle())?;

            // Log startup
            log::info!("TeleDrive Desktop v{} started", env!("CARGO_PKG_VERSION"));

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Error while running TeleDrive Desktop");
}
