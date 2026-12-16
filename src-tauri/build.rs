fn main() {
    println!("cargo:rerun-if-changed=../launcher/launcher.ico");
    tauri_build::build()
}
