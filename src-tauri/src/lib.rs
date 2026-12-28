mod backup;
mod printer;

#[cfg(not(target_os = "macos"))]
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_sql::Builder::default().build())
    .invoke_handler(tauri::generate_handler![
      printer::list_system_printers,
      printer::print_escpos_receipt,
      printer::open_cash_drawer,
      printer::print_current_webview,
      backup::get_database_info,
      backup::create_database_backup,
      backup::restore_database_backup,
      backup::delete_database_backup,
      backup::export_csv_file,
      backup::export_binary_file,
      backup::fetch_remote_image_data_url,
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // On Windows & Linux, remove the native OS title bar so the React UI
      // renders integrated Minimize / Maximize / Close controls full-bleed.
      // On macOS, `titleBarStyle: "Overlay"` keeps native traffic lights overlaid cleanly.
      #[cfg(not(target_os = "macos"))]
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_decorations(false);
      }

      // Daily automatic backup of assemble.db with 7-day rotation
      backup::run_daily_auto_backup(app.handle());

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
