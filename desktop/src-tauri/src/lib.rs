//! Job Bunny desktop shell.
//! - Spawns the TypeScript backend (server/dist/index.js) as a child process unless
//!   JOB_BUNNY_NO_SIDECAR=1 (dev mode, where `npm run dev` already runs it).
//! - Widget window: transparent, frameless, always-on-top, no taskbar entry, never steals focus.
//! - Tray menu: show/hide Bunny, open dashboard, quit.
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

struct Sidecar(Mutex<Option<Child>>);

fn spawn_server(app: &tauri::AppHandle) -> Option<Child> {
    if std::env::var("JOB_BUNNY_NO_SIDECAR").ok().as_deref() == Some("1") {
        return None;
    }
    // Packaged: resources/server/dist/index.js next to the binary. Dev: ../server/dist/index.js.
    let candidates = [
        app.path().resource_dir().ok().map(|p| p.join("server/dist/index.js")),
        std::env::current_dir().ok().map(|p| p.join("../server/dist/index.js")),
    ];
    let script = candidates.into_iter().flatten().find(|p| p.exists())?;
    let data_dir = app.path().app_data_dir().ok()?;
    std::fs::create_dir_all(&data_dir).ok()?;
    Command::new("node")
        .arg(&script)
        .env("JOB_BUNNY_DATA_DIR", &data_dir)
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .spawn()
        .ok()
}

fn open_dashboard(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("dashboard") {
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "dashboard", WebviewUrl::App("index.html#/dashboard/jobs".into()))
        .title("Job Bunny — Dashboard")
        .inner_size(1180.0, 780.0)
        .min_inner_size(860.0, 560.0)
        .center()
        .build();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .manage(Sidecar(Mutex::new(None)))
        .setup(|app| {
            let handle = app.handle().clone();
            if let Some(child) = spawn_server(&handle) {
                *app.state::<Sidecar>().0.lock().unwrap() = Some(child);
            }
            // Tray
            let show = MenuItem::with_id(app, "show", "Show / hide Bunny", true, None::<&str>)?;
            let dash = MenuItem::with_id(app, "dashboard", "Open dashboard", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Job Bunny", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &dash, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .tooltip("Job Bunny")
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("widget") {
                            if w.is_visible().unwrap_or(false) { let _ = w.hide(); } else { let _ = w.show(); }
                        }
                    }
                    "dashboard" => open_dashboard(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the widget hides it (tray keeps the app alive); closing dashboard just closes it.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "widget" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Job Bunny")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(mut child) = app.state::<Sidecar>().0.lock().unwrap().take() {
                    let _ = child.kill();
                }
            }
        });
}
