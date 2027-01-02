/** Packs a build's app files for the BUILD_FILES bucket (worker/kept-build-files.ts). */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
	BUILD_FILES_PATH,
	keptType,
	type KeptBuild,
	type KeptIndex
} from '../../worker/kept-build-index.ts';

/** The bucket, as wrangler.jsonc names it too. */
export const BUILD_FILES_BUCKET = 'the-midnight-saloon-build-files';
/** Builds kept: a changeover needs two, more when deploys come close together. */
export const BUILDS_KEPT = 5;

/** The captions' runtime (15 MB), which only their download asks for: too big to keep a copy a build. */
const NOT_KEPT = /^ort-wasm.*\.wasm$/;

/** The build's hashed files, by their address after BUILD_FILES_PATH. */
export function buildFiles(buildDir: string): Map<string, Buffer> {
	const root = join(buildDir, BUILD_FILES_PATH);
	const files = new Map<string, Buffer>();
	for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile() || !keptType(entry.name) || NOT_KEPT.test(entry.name)) continue;
		const file = join(entry.parentPath, entry.name);
		files.set(relative(root, file).replaceAll('\\', '/'), readFileSync(file));
	}
	return files;
}

export function packFiles(files: ReadonlyMap<string, Buffer>): {
	bytes: Buffer;
	places: KeptBuild['files'];
} {
	const places: Record<string, [number, number]> = {};
	let start = 0;
	for (const [path, bytes] of files) {
		places[path] = [start, bytes.length];
		start += bytes.length;
	}
	return { bytes: Buffer.concat([...files.values()]), places };
}

/** The index with this build first, and the packs of the builds it no longer keeps. */
export function withBuild(
	index: KeptIndex,
	build: KeptBuild
): { index: KeptIndex; dropped: string[] } {
	const all = [build, ...index.filter(({ pack }) => pack !== build.pack)];
	return {
		index: all.slice(0, BUILDS_KEPT),
		dropped: all.slice(BUILDS_KEPT).map(({ pack }) => pack)
	};
}
