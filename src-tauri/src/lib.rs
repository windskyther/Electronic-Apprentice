use tauri::{LogicalPosition, LogicalSize, Size, WebviewWindow};

#[tauri::command]
fn set_always_on_top(window: WebviewWindow, pinned: bool) -> Result<(), String> {
    window
        .set_always_on_top(pinned)
        .map_err(|e| format!("无法切换置顶状态: {e}"))
}

#[tauri::command]
fn set_mini_mode(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    if enabled {
        let _ = window.unmaximize();
        window
            .set_min_size(Some(Size::Logical(LogicalSize::new(340.0, 480.0))))
            .map_err(|e| format!("无法设置迷你窗最小尺寸: {e}"))?;
        window
            .set_size(Size::Logical(LogicalSize::new(430.0, 680.0)))
            .map_err(|e| format!("无法调整为迷你窗尺寸: {e}"))?;
        window
            .set_always_on_top(true)
            .map_err(|e| format!("无法置顶迷你窗: {e}"))?;

        // Dock cleanly near the right edge of the active monitor for side-by-side study
        if let Ok(Some(monitor)) = window.current_monitor() {
            let scale = monitor.scale_factor();
            let screen_w = monitor.size().width as f64 / scale;
            let screen_h = monitor.size().height as f64 / scale;
            let pos_x = (screen_w - 430.0 - 24.0).max(16.0);
            let pos_y = ((screen_h - 680.0) / 2.0).max(24.0);
            let _ = window.set_position(tauri::Position::Logical(LogicalPosition::new(
                pos_x, pos_y,
            )));
        }
    } else {
        window
            .set_always_on_top(false)
            .map_err(|e| format!("无法取消置顶: {e}"))?;
        window
            .set_min_size(Some(Size::Logical(LogicalSize::new(720.0, 520.0))))
            .map_err(|e| format!("无法恢复最小尺寸: {e}"))?;
        window
            .set_size(Size::Logical(LogicalSize::new(1180.0, 780.0)))
            .map_err(|e| format!("无法恢复标准尺寸: {e}"))?;
        let _ = window.center();
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![set_always_on_top, set_mini_mode])
        .run(tauri::generate_context!())
        .expect("error while running Electronic Apprentice desktop app");
}
