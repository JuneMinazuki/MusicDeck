mod mdeck;

use mdeck::PendingMdeckState;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

fn find_mdeck_arg(args: &[String]) -> Option<String> {
    args.iter()
        .skip(1)
        .find(|arg| arg.to_lowercase().ends_with(".mdeck"))
        .cloned()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(PendingMdeckState(Mutex::new(None)))
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
            if let Some(mdeck_path) = find_mdeck_arg(&args) {
                let _ = app.emit("open-mdeck-file", mdeck_path);
            }
        }))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let args: Vec<String> = std::env::args().collect();
            if let Some(mdeck_path) = find_mdeck_arg(&args) {
                if let Some(state) = app.try_state::<PendingMdeckState>() {
                    if let Ok(mut guard) = state.0.lock() {
                        *guard = Some(mdeck_path);
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            mdeck::export_mdeck,
            mdeck::import_mdeck,
            mdeck::take_pending_mdeck
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { ref urls } = event {
            for url in urls {
                if let Ok(path) = url.to_file_path() {
                    let path_str = path.to_string_lossy().to_string();
                    if path_str.to_lowercase().ends_with(".mdeck") {
                        if let Some(state) = app_handle.try_state::<PendingMdeckState>() {
                            if let Ok(mut guard) = state.0.lock() {
                                *guard = Some(path_str.clone());
                            }
                        }
                        let _ = app_handle.emit("open-mdeck-file", path_str);
                        break;
                    }
                }
            }
        }
        let _ = (app_handle, event);
    });
}
