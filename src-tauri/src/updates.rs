use crate::AppState;
use serde::Serialize;
use std::sync::atomic::Ordering;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub available: bool,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub message: String,
}

pub fn check_on_startup(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        if let Err(error) = check_startup_inner(app).await {
            eprintln!("MemeDock 更新检查失败：{error}");
        }
    });
}

async fn check_startup_inner(app: AppHandle) -> tauri_plugin_updater::Result<()> {
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(10))
        .build()?;
    let Some(update) = updater.check().await? else {
        return Ok(());
    };
    prompt_install(app, update);
    Ok(())
}

pub async fn check_manual(app: AppHandle) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("初始化更新器失败：{e}"))?;

    let update = updater
        .check()
        .await
        .map_err(|e| format!("检查更新失败：{e}"))?;

    match update {
        Some(update) => {
            let latest = update.version.clone();
            let current = update.current_version.clone();
            prompt_install(app, update);
            Ok(UpdateCheckResult {
                available: true,
                current_version: current,
                latest_version: Some(latest.clone()),
                message: format!("发现新版本 v{latest}"),
            })
        }
        None => Ok(UpdateCheckResult {
            available: false,
            current_version,
            latest_version: None,
            message: "当前已是最新版本".to_string(),
        }),
    }
}

pub fn check_from_tray(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        match check_manual(app.clone()).await {
            Ok(res) if !res.available => {
                app.dialog()
                    .message(format!(
                        "当前已是最新版本（v{}）。",
                        res.current_version
                    ))
                    .title("MemeDock 更新")
                    .kind(MessageDialogKind::Info)
                    .show(|_| {});
            }
            Ok(_) => {}
            Err(error) => {
                app.dialog()
                    .message(error)
                    .title("MemeDock 更新")
                    .kind(MessageDialogKind::Error)
                    .show(|_| {});
            }
        }
    });
}

fn prompt_install(app: AppHandle, mut update: Update) {
    update.timeout = Some(Duration::from_secs(300));
    let mut prompt = app
        .dialog()
        .message(format!(
            "发现 MemeDock {}，当前版本为 {}。现在下载安装？安装时应用会退出。",
            update.version, update.current_version
        ))
        .title("MemeDock 更新")
        .buttons(MessageDialogButtons::OkCancelCustom(
            "下载并安装".into(),
            "稍后".into(),
        ));

    if let Some(main) = app.get_webview_window("main") {
        if main.is_visible().unwrap_or(false) {
            prompt = prompt.parent(&main);
        }
    }
    app.state::<AppState>()
        .update_prompt_open
        .store(true, Ordering::Relaxed);
    prompt.show(move |confirmed| {
        app.state::<AppState>()
            .update_prompt_open
            .store(false, Ordering::Relaxed);
        if !confirmed {
            return;
        }
        tauri::async_runtime::spawn(async move {
            match update.download_and_install(|_, _| {}, || {}).await {
                Ok(()) => app.restart(),
                Err(error) => app
                    .dialog()
                    .message(format!("更新失败，可以在下次启动时重试。\n{error}"))
                    .title("MemeDock 更新")
                    .kind(MessageDialogKind::Error)
                    .show(|_| {}),
            }
        });
    });
}
