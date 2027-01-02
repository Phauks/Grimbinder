//! Memory pdf.js writes a picture's bytes in, and how it hears that there is more of it.

use core::arch::wasm32::memory_size;
use core::sync::atomic::{AtomicUsize, Ordering::Relaxed};

#[link(wasm_import_module = "pdfjs")]
unsafe extern "C" {
    fn _emscripten_resize_heap(size: usize) -> i32;
}

const PAGE: usize = 65536;
/// The length of a block is kept in front of it.
const HEAD: usize = 8;
static SEEN: AtomicUsize = AtomicUsize::new(0);

/// pdf.js reads through views that end where memory did when it last asked for more, so it is
/// made to ask again once memory has grown. Called before anything is handed over.
pub fn show() {
    if SEEN.load(Relaxed) != memory_size(0) {
        unsafe { _emscripten_resize_heap(memory_size(0) * PAGE) };
        SEEN.store(memory_size(0), Relaxed);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn start() {
    SEEN.store(memory_size(0), Relaxed);
}

#[unsafe(no_mangle)]
pub extern "C" fn _malloc(size: usize) -> *mut u8 {
    let mut block = vec![0u8; size + HEAD].into_boxed_slice();
    block[..4].copy_from_slice(&(size as u32).to_le_bytes());
    let at = Box::into_raw(block).cast::<u8>();
    show();
    unsafe { at.add(HEAD) }
}

/// # Safety
/// `at` is from `_malloc`, and freed once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn _free(at: *mut u8) {
    unsafe {
        let block = at.sub(HEAD);
        let size = u32::from_le_bytes(block.cast::<[u8; 4]>().read()) as usize;
        drop(Box::from_raw(core::ptr::slice_from_raw_parts_mut(
            block,
            size + HEAD,
        )));
    }
}

/// # Safety
/// `at` is from `_malloc(size)`, or nothing with a size of 0.
pub unsafe fn bytes<'a>(at: *const u8, size: usize) -> &'a [u8] {
    if at.is_null() || size == 0 {
        &[]
    } else {
        unsafe { core::slice::from_raw_parts(at, size) }
    }
}
