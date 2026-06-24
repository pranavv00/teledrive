use notify::{Watcher, RecursiveMode, Event, EventKind, RecommendedWatcher, Config};
use serde::{Serialize, Deserialize};
use std::path::PathBuf;
use std::sync::mpsc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncEvent {
    pub path: String,
    pub kind: String,
    pub timestamp: i64,
}

/// Start watching a directory for file changes.
/// Emits "sync:file-changed" events to the frontend.
#[tauri::command]
pub async fn start_sync_watcher(
    app: AppHandle,
    watch_path: String,
) -> Result<String, String> {
    let path = PathBuf::from(&watch_path);

    if !path.exists() {
        std::fs::create_dir_all(&path)
            .map_err(|e| format!("Failed to create sync directory: {}", e))?;
    }

    let app_handle = app.clone();

    std::thread::spawn(move || {
        let (tx, rx) = mpsc::channel::<notify::Result<Event>>();

        let mut watcher = RecommendedWatcher::new(tx, Config::default().with_poll_interval(Duration::from_secs(2)))
            .expect("Failed to create file watcher");

        watcher
            .watch(&path, RecursiveMode::Recursive)
            .expect("Failed to start watching directory");

        log::info!("Started watching: {}", path.display());

        for result in rx {
            match result {
                Ok(event) => {
                    let kind = match event.kind {
                        EventKind::Create(_) => "create",
                        EventKind::Modify(_) => "modify",
                        EventKind::Remove(_) => "remove",
                        _ => continue,
                    };

                    for changed_path in &event.paths {
                        let sync_event = SyncEvent {
                            path: changed_path.to_string_lossy().to_string(),
                            kind: kind.to_string(),
                            timestamp: chrono::Utc::now().timestamp(),
                        };

                        let _ = app_handle.emit("sync:file-changed", &sync_event);
                        log::info!("File {}: {}", kind, changed_path.display());
                    }
                }
                Err(e) => {
                    log::error!("Watch error: {}", e);
                }
            }
        }
    });

    Ok(format!("Watching: {}", watch_path))
}

/// Stop syncing (placeholder — in production, track watcher handles)
#[tauri::command]
pub async fn stop_sync_watcher() -> Result<String, String> {
    Ok("Sync watcher stopped".to_string())
}
