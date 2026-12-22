//! 平台接口。两个实现提供相同的常量和函数，其余模块不含平台分支。
//!
//! | 分组 | 接口 |
//! |---|---|
//! | 客户端安装结构 | `EXE`、`NODE`、`CLI_BIN`、`resources`、`client_command`、`candidates`、`chosen`、`location`、`NATIVE_UPDATE_SWITCH` |
//! | 客户端安装包 | `CLIENT_FEED`、`FEED_DIGEST`、`DISK_FULL`、`client_url`、`SETUP`、`SETUP_FILTER`、`client_package`、`install_conflict`、`install_client` |
//! | 启动器更新 | `IN_PLACE_UPDATE`、`installed_launcher`、`launcher_asset`、`launcher_package`、`open_shared`、`update_launcher` |
//! | 窗口 | `app_page`、`set_taskbar_icon`、`run_event`、`skip_welcome` |
//! | 系统 | `user_dirs`、`hidden`、`confirm`、`open`、`APPS`、`running`、`login`、`set_login`、`wake_thread`、`protect`、`system_proxy` |

#[cfg(windows)]
mod authenticode;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod welcome;
#[cfg(windows)]
mod windows;

#[cfg(windows)]
pub use welcome::skip_welcome;
#[cfg(target_os = "macos")]
pub fn skip_welcome(_: &mut std::process::Child) {}

#[cfg(target_os = "macos")]
pub use macos::*;
#[cfg(windows)]
pub use windows::*;

/// 仅传递系统验签接口产生的诊断，不公开路径及内部异常。
pub fn verification_detail(error: &anyhow::Error) -> Option<String> {
    #[cfg(windows)]
    return error
        .downcast_ref::<authenticode::NativeError>()
        .map(ToString::to_string);
    #[cfg(target_os = "macos")]
    {
        let _ = error;
        None
    }
}
