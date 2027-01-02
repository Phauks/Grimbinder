/** What each is called there, and the file or folder it comes from. */
export const PDF_FILES = {
	// The two pdf.js asks for by these names are C; ours are in Rust (programs/pdf-pictures).
	'openjpeg.wasm': 'src/lib/ui/pdf/jpeg2000.wasm',
	'jbig2.wasm': 'src/lib/ui/pdf/fax.wasm',
	cmaps: 'node_modules/pdfjs-dist/cmaps',
	fonts: 'node_modules/pdfjs-dist/standard_fonts'
} as const;
