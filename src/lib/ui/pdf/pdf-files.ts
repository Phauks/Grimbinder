/**
 * Files the PDF reader asks for, put beside the build by vite.config.ts and never precached. A
 * device keeps what it was sent, so the address changes with them: with pdf.js's version, and
 * with the number after it when a .wasm of our own changes (`scripts/pdf-files.test.ts`).
 */
export const PDF_FILES_AT = '/pdf/6.5.438-1/';
