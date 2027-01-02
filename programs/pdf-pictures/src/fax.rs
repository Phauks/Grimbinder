//! Black and white pictures, as fax machines and scanners pack them: CCITT and JBIG2. They go out
//! a bit for each dot, with black as 0.

use crate::memory::{bytes, show};
use hayro_ccitt::{Decoder, EncodingMode};
use hayro_jbig2::{Globals, Page};

#[link(wasm_import_module = "pdfjs")]
unsafe extern "C" {
    fn _setImageData(at: *const u8, row: usize, row_here: usize, rows: usize);
}

fn hand_over(picture: &[u8], row: usize) {
    if row == 0 || picture.is_empty() {
        return;
    }
    show();
    unsafe { _setImageData(picture.as_ptr(), row, row, picture.len() / row) };
}

struct Rows {
    picture: Vec<u8>,
    columns: u32,
    row: usize,
    at: usize,
}

impl Decoder for Rows {
    fn push_row(&mut self, changes: &[u32]) {
        let Some(row) = self.picture.get_mut(self.at..self.at + self.row) else {
            return;
        };
        self.at += self.row;
        for black in changes.chunks(2) {
            let end = black
                .get(1)
                .copied()
                .unwrap_or(self.columns)
                .min(self.columns);
            for dot in black[0].min(end)..end {
                row[dot as usize / 8] &= !(0x80 >> (dot % 8));
            }
        }
    }
}

/// # Safety
/// `at` and `size` are bytes from `_malloc`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn _ccitt_decode(
    at: *const u8,
    size: usize,
    width: u32,
    height: u32,
    k: i32,
    end_of_line: i32,
    byte_aligned: i32,
    black_is_1: i32,
    columns: u32,
    rows: u32,
) {
    let columns = if columns == 0 { width } else { columns };
    let rows = if rows == 0 { height } else { rows };
    let row = columns.div_ceil(8) as usize;
    let Some(all) = row
        .checked_mul(rows as usize)
        .filter(|&all| all <= isize::MAX as usize)
    else {
        return;
    };
    let mut picture = Vec::new();
    if picture.try_reserve_exact(all).is_err() {
        return;
    }
    picture.resize(all, 0xFF);
    let mut out = Rows {
        picture,
        columns,
        row,
        at: 0,
    };
    let settings = hayro_ccitt::DecodeSettings {
        columns,
        rows,
        end_of_block: true,
        end_of_line: end_of_line != 0,
        rows_are_byte_aligned: byte_aligned != 0,
        encoding: match k {
            ..0 => EncodingMode::Group4,
            0 => EncodingMode::Group3_1D,
            1.. => EncodingMode::Group3_2D,
        },
        strict: false,
        cancel: None,
    };
    // A file cut short keeps the rows it has.
    let _ = hayro_ccitt::decode(unsafe { bytes(at, size) }, &mut out, &settings);
    if black_is_1 != 0 {
        out.picture.iter_mut().for_each(|dots| *dots = !*dots);
    }
    hand_over(&out.picture, row);
}

fn jbig2(data: &[u8], shared: &[u8], width: u32, height: u32) -> hayro_jbig2::Result<Vec<u8>> {
    let settings = hayro_jbig2::DecodeSettings {
        strict: false,
        ..Default::default()
    };
    let shared = if shared.is_empty() {
        None
    } else {
        Some(Globals::new(shared, &settings)?)
    };
    let page = Page::new_embedded(data, shared.as_ref(), &settings)?.decode()?;
    let row = width.div_ceil(8) as usize;
    let mut picture = vec![0xFF; row * height as usize];
    for (to, from) in picture.chunks_exact_mut(row.max(1)).zip(page.rows()) {
        for (dots, black) in to
            .iter_mut()
            .zip(from.iter().flat_map(|dots| dots.to_be_bytes()))
        {
            *dots = !black;
        }
    }
    Ok(picture)
}

/// # Safety
/// `at` and `size`, and `shared` and `shared_size` unless 0, are bytes from `_malloc`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn _jbig2_decode(
    at: *const u8,
    size: usize,
    width: u32,
    height: u32,
    shared: *const u8,
    shared_size: usize,
) {
    let (data, shared) = unsafe { (bytes(at, size), bytes(shared, shared_size)) };
    if let Ok(picture) = jbig2(data, shared, width, height) {
        hand_over(&picture, width.div_ceil(8) as usize);
    }
}
