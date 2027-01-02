/**
 * Files of ours the sealed reader asks for by name, as it can load none itself, each only when a
 * PDF needs it, such as the characters of a font that isn't in the file. None is written in C
 * (Trevor, 2027-01-01: "Prefer no C").
 */
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import type { DataKind } from './messages.ts';
import { PDF_FILES_AT } from './pdf-files.ts';

const PICTURES = ['openjpeg.wasm', 'jbig2.wasm'];
const FONT = /^[\w-]+\.(bcmap|pfb|ttf)$/;

async function load(name: string): Promise<ArrayBuffer | undefined> {
	const answer = await fetchWithTimeout(PDF_FILES_AT + name).catch(() => undefined);
	// An address with no file gets the app's page.
	if (!answer?.ok || answer.headers.get('Content-Type')?.startsWith('text/html')) return undefined;
	return answer.arrayBuffer().catch(() => undefined);
}

export async function dataFile(kind: DataKind, name: string): Promise<ArrayBuffer | undefined> {
	if (kind === 'wasmUrl') return PICTURES.includes(name) ? load(name) : undefined;
	if (!FONT.test(name)) return undefined;
	return load(`${kind === 'cMapUrl' ? 'cmaps' : 'fonts'}/${name}`);
}
