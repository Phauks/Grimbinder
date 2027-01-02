# Pictures in PDFs

pdf.js, which reads PDFs in the app (`src/lib/ui/pdf`), is JavaScript, but leaves two kinds of
picture to WebAssembly built from C. We use none of those (Trevor, 2027-01-01: "Prefer no C"). These
are the same two in Rust, made from the decoders of [hayro](https://github.com/LaurenzV/hayro):

- `src/jpeg2000.rs`: JPEG 2000, in place of `openjpeg.wasm`.
- `src/fax.rs`: CCITT and JBIG2, as scanners make them, in place of `jbig2.wasm`.

`npm run pdf:pictures` builds both into `src/lib/ui/pdf/`. It needs Rust, with
`rustup target add wasm32-unknown-unknown`. The `.wasm` files are in the repository, so nothing else does.

pdf.js calls its own by letters that can change with any release, and the build reads them from the
pdf.js that is installed. So after updating pdf.js run it again when `scripts/pdf-files.test.ts`
fails, and look at a PDF with such a picture. Change the address in `src/lib/ui/pdf/pdf-files.ts`
whenever one of the files changes, as devices keep what they have.
