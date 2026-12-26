fn main() {
    tauri_plugin::Builder::new(&["call", "save_start", "save_part", "save_end", "share"])
        .android_path("android")
        .build();
}
