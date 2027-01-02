//! The picture readers pdf.js loads as WebAssembly, in Rust instead of C (README.md). Each has
//! the way in and out of the one it stands in for; scripts/pdf-pictures.ts gives both their names.

#[cfg(feature = "fax")]
mod fax;
#[cfg(feature = "jpeg2000")]
mod jpeg2000;
mod memory;
