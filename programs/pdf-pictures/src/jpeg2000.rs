//! JPEG 2000 pictures, each part of a dot's colour as a byte.

use crate::memory::{bytes, show};
use hayro_jpeg2000::{DecodeSettings, DecoderContext, Image};

#[link(wasm_import_module = "pdfjs")]
unsafe extern "C" {
    fn _setImageData(at: *const u8, size: usize);
    fn _storeErrorMessage(at: *const u8);
}

struct Wanted {
    /// Parts of a colour; 0 is red, green, blue and how solid.
    parts: usize,
    /// As numbers in a palette.
    indexed: bool,
    /// Halved so many times.
    halved: u32,
    /// Always as many parts as asked for.
    pad: bool,
}

fn decode(data: &[u8], wanted: &Wanted) -> Result<Vec<u8>, String> {
    let mut settings = DecodeSettings {
        resolve_palette_indices: !wanted.indexed,
        strict: false,
        ..Default::default()
    };
    let open = |settings: &DecodeSettings| Image::new(data, settings).map_err(|e| format!("{e:?}"));
    let mut image = open(&settings)?;
    let (width, height) = (
        image.width().div_ceil(1 << wanted.halved),
        image.height().div_ceil(1 << wanted.halved),
    );
    if wanted.halved > 0 {
        settings.target_resolution = Some((width, height));
        image = open(&settings)?;
    }
    let (width, height) = (width as usize, height as usize);
    let (from_width, from_height) = (image.width() as usize, image.height() as usize);
    let mut context = DecoderContext::default();
    let decoded = image.decode(&mut context).map_err(|e| format!("{e:?}"))?;
    let has = decoded.components().len();
    let from = decoded.data_u8().map_err(|e| format!("{e:?}"))?;
    let parts = match wanted.parts {
        0 => 4,
        parts if wanted.pad => parts,
        parts => parts.min(has),
    };
    if parts == has && (from_width, from_height) == (width, height) {
        return Ok(from);
    }
    // Which of its parts each one is; the rest are left full.
    let grey = wanted.parts == 0 && has < 3;
    let source = |part: usize| match part {
        3 if grey => (has == 2).then_some(1),
        _ if grey => Some(0),
        _ => (part < has).then_some(part),
    };
    let mut picture = vec![0xFF; width * height * parts];
    for (at, dot) in picture.chunks_exact_mut(parts).enumerate() {
        let (x, y) = (
            at % width * from_width / width,
            at / width * from_height / height,
        );
        let here = (y * from_width + x) * has;
        for (part, to) in dot.iter_mut().enumerate() {
            if let Some(part) = source(part) {
                *to = from[here + part];
            }
        }
    }
    Ok(picture)
}

/// # Safety
/// `at` and `size` are bytes from `_malloc`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn _jp2_decode(
    at: *const u8,
    size: usize,
    parts: i32,
    indexed: i32,
    _solid_in_data: i32,
    halved: i32,
    pad: i32,
) -> i32 {
    let wanted = Wanted {
        parts: parts.max(0) as usize,
        indexed: indexed != 0,
        halved: halved.clamp(0, 31) as u32,
        pad: pad != 0,
    };
    match decode(unsafe { bytes(at, size) }, &wanted) {
        Ok(picture) => {
            show();
            unsafe { _setImageData(picture.as_ptr(), picture.len()) };
            0
        }
        Err(why) => {
            let why = [why.as_bytes(), &[0]].concat();
            show();
            unsafe { _storeErrorMessage(why.as_ptr()) };
            1
        }
    }
}
