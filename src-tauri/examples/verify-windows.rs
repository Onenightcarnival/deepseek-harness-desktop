//! Windows 镜像构建与启动器共用官方安装包校验。
#[cfg(windows)]
#[path = "../src/platform/authenticode.rs"]
pub mod authenticode;

#[cfg(windows)]
fn main() -> anyhow::Result<()> {
    let mut args = std::env::args_os().skip(1);
    let file = args.next().expect("installer path");
    let expected = args.next().expect("installer version");
    let version = authenticode::client_version(std::path::Path::new(&file))?;
    anyhow::ensure!(expected == version.as_str(), "wrongInstaller");
    Ok(())
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows only")
}
