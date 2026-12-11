mod lan_sync;

use lan_sync::LanSyncStatus;
use tauri::{
    window::Color, AppHandle, Emitter, LogicalPosition, Manager, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

#[tauri::command]
fn set_always_on_top(window: WebviewWindow, pinned: bool) -> Result<(), String> {
    window
        .set_always_on_top(pinned)
        .map_err(|e| format!("无法切换置顶状态: {e}"))
}

#[tauri::command]
async fn toggle_mini_window(
    app: AppHandle,
    active_session_id: Option<String>,
) -> Result<bool, String> {
    if let Some(existing) = app.get_webview_window("mini") {
        existing
            .close()
            .map_err(|e| format!("无法关闭伴学悬浮窗: {e}"))?;
        let _ = app.emit("ea-mini-closed", ());
        return Ok(false);
    }

    let cleaned_session = active_session_id
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let serialized_session =
        serde_json::to_string(&cleaned_session).unwrap_or_else(|_| "null".to_string());

    // Inject window identity before page scripts run; keep WebviewUrl strictly "index.html"
    // so Windows Tauri embedded asset resolver never fails on query-string paths.
    let init_script = format!(
        "window.__EA_MINI_WINDOW__ = true; window.__EA_MINI_SESSION_ID__ = {serialized_session};"
    );

    let mini_w = 360.0_f64;
    let mini_h = 520.0_f64;

    let mini = WebviewWindowBuilder::new(&app, "mini", WebviewUrl::App("index.html".into()))
        .title("伴学悬浮窗")
        .inner_size(mini_w, mini_h)
        .min_inner_size(280.0, 360.0)
        .resizable(true)
        .decorations(false)
        .transparent(true)
        .background_color(Color(0, 0, 0, 0))
        .shadow(false)
        .always_on_top(true)
        .initialization_script(&init_script)
        .build()
        .map_err(|e| format!("无法创建伴学悬浮窗: {e}"))?;

    // Dock cleanly near the bottom-right of the active monitor
    if let Some(main_win) = app.get_webview_window("main") {
        if let Ok(Some(monitor)) = main_win.current_monitor() {
            let scale = monitor.scale_factor();
            let screen_w = monitor.size().width as f64 / scale;
            let screen_h = monitor.size().height as f64 / scale;
            let pos_x = (screen_w - mini_w - 28.0).max(16.0);
            let pos_y = (screen_h - mini_h - 68.0).max(24.0);
            let _ = mini.set_position(tauri::Position::Logical(LogicalPosition::new(
                pos_x, pos_y,
            )));
        }
    }

    let app_for_close = app.clone();
    mini.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            let _ = app_for_close.emit("ea-mini-closed", ());
        }
    });

    Ok(true)
}

#[tauri::command]
async fn close_mini_window(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("mini") {
        existing
            .close()
            .map_err(|e| format!("无法关闭伴学悬浮窗: {e}"))?;
    }
    let _ = app.emit("ea-mini-closed", ());
    Ok(())
}

#[tauri::command]
fn broadcast_sync(app: AppHandle, source_window: String) -> Result<(), String> {
    app.emit("ea-store-sync", source_window)
        .map_err(|e| format!("跨窗口同步广播失败: {e}"))
}

#[tauri::command]
fn start_lan_sync(app: AppHandle) -> Result<LanSyncStatus, String> {
    lan_sync::start_server(app)
}

#[tauri::command]
fn stop_lan_sync() -> Result<(), String> {
    lan_sync::stop_server()
}

#[tauri::command]
fn get_lan_sync_status() -> LanSyncStatus {
    lan_sync::current_status()
}

#[tauri::command]
fn publish_lan_envelope(payload_json: String) -> Result<usize, String> {
    lan_sync::publish_outgoing(payload_json)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .on_window_event(|window, event| {
            // Closing the main window cleanly closes the companion mini window as well
            if window.label() == "main" && matches!(event, WindowEvent::Destroyed) {
                let _ = lan_sync::stop_server();
                if let Some(mini) = window.app_handle().get_webview_window("mini") {
                    let _ = mini.close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            set_always_on_top,
            toggle_mini_window,
            close_mini_window,
            broadcast_sync,
            start_lan_sync,
            stop_lan_sync,
            get_lan_sync_status,
            publish_lan_envelope
        ])
        .run(tauri::generate_context!())
        .expect("error while running Electronic Apprentice desktop app");
}
