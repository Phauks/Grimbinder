/**
 * What the BUILD_FILES bucket holds, shared by the script that fills it
 * (scripts/keep-build-files.ts) and the Worker that reads it (kept-build-files.ts). Nothing here
 * needs the Workers runtime or its types.
 */

export const INDEX_KEY = 'index.json';

/** Where build files are served. The index leaves it out, as every request may read it all. */
export const BUILD_FILES_PATH = '/_app/immutable/';

export interface KeptBuild {
	/** The key of the object that holds its files one after another. */
	pack: string;
	/** Each file's place in the pack, by address after BUILD_FILES_PATH: where it starts and its length in bytes. */
	files: Readonly<Record<string, readonly [start: number, length: number]>>;
}

/** Newest build first. */
export type KeptIndex = readonly KeptBuild[];

/** What the build makes; a file of another kind is not kept (source maps are for Diagnostics). */
export const KEPT_TYPES: Readonly<Record<string, string>> = {
	js: 'text/javascript',
	css: 'text/css',
	woff2: 'font/woff2',
	woff: 'font/woff',
	svg: 'image/svg+xml',
	jpg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	wasm: 'application/wasm'
};

export function keptType(path: string): string | undefined {
	return KEPT_TYPES[path.slice(path.lastIndexOf('.') + 1)];
}
