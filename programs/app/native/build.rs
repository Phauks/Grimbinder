fn main() {
    tauri_plugin::Builder::new(&["call", "save_start", "save_part", "save_end", "share", "push_state", "push_ask", "push_on", "push_off", "push_words"])
        .android_path("android")
        .build();
}
