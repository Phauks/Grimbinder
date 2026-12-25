/**
 * What a screen downloads before it opens stays under a limit (Trevor picked opening speed as the
 * first improvement, 2026-12-22): Home went from 97 files in October to 331 in December without
 * anyone noticing, one import at a time. Adds up the scripts and styles each screen loads, as
 * Brotli sends them, from the build's own manifest. Run after `npm run build` (CI does):
 * `npm run check:load-size`.
 *
 * Over a limit: load what the change added when it is first used (`LazyDialog`, `import()`), or
 * import core's own file rather than an `index.ts`. A limit goes up only when the screen itself
 * shows more, and the PR says so; well under one, lower it. Each has about 5% to spare. A
 * feature's wording counts only on the screens whose code names it (`wording-by-module.ts`).
 * All went up about 4% on 2026-12-23, for updates that download half as many files
 * (`minifyInternalExports` in vite.config.ts). New game went up 10 KB on 2026-12-25: its
 * Collection menu lists the Library's collections that link to scripts, and their versions.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

/** The most each screen may load, in KB (1,000 bytes) of Brotli. */
export const LIMITS_KB: Readonly<Record<string, number>> = {
	'/': 600,
	'/join': 775,
	'/join/[code]': 775,
	'/play': 775,
	'/new': 760,
	'/game/[gameId]': 1350
};

export interface ManifestEntry {
	file: string;
	imports?: string[];
	css?: string[];
}
export type Manifest = Readonly<Record<string, ManifestEntry>>;

/** Every file these manifest entries load before they run, each once. */
export function filesLoaded(manifest: Manifest, entries: readonly string[]): Set<string> {
	const seen = new Set<string>();
	const files = new Set<string>();
	const visit = (key: string) => {
		if (seen.has(key)) return;
		seen.add(key);
		const entry = manifest[key];
		if (!entry) throw new Error(`the build's manifest has no ${key}`);
		files.add(entry.file);
		for (const css of entry.css ?? []) files.add(css);
		for (const next of entry.imports ?? []) visit(next);
	};
	for (const key of entries) visit(key);
	return files;
}

/** Each route's page node, from the client app SvelteKit generates: `"/new": [12]`. */
export function routeNodes(app: string): Map<string, number> {
	const nodes = new Map<string, number>();
	const dictionary = app.slice(app.indexOf('export const dictionary'));
	for (const [, route, node] of dictionary.matchAll(/^\s*"(\/[^"]*)": \[~?(\d+)/gm))
		nodes.set(route, Number(node));
	return nodes;
}

if (process.argv.includes('--run')) {
	const root = fileURLToPath(new URL('..', import.meta.url));
	const client = join(root, '.svelte-kit/output/client');
	const generated = '.svelte-kit/generated/build/client-optimized';
	const manifest = JSON.parse(
		readFileSync(join(client, '.vite/manifest.json'), 'utf8')
	) as Manifest;
	const nodes = routeNodes(readFileSync(join(root, generated, 'app.js'), 'utf8'));
	const start = Object.keys(manifest).filter(
		(key) => key === `${generated}/app.js` || /\/runtime\/client\/(client-)?entry\.js$/.test(key)
	);
	const sizes = new Map<string, number>();
	const size = (file: string) => {
		let bytes = sizes.get(file);
		if (bytes === undefined) {
			const quality = { [constants.BROTLI_PARAM_QUALITY]: 5 };
			bytes = brotliCompressSync(readFileSync(join(client, file)), { params: quality }).length;
			sizes.set(file, bytes);
		}
		return bytes;
	};
	let over = false;
	for (const [route, limit] of Object.entries(LIMITS_KB)) {
		const node = nodes.get(route);
		if (node === undefined) throw new Error(`no route ${route}`);
		// The root layout (0) and error page (1) load with every screen.
		const pages = [0, 1, node].map((n) => `${generated}/nodes/${n}.js`);
		const files = filesLoaded(manifest, [...start, ...pages]);
		const kb = Math.ceil([...files].reduce((sum, file) => sum + size(file), 0) / 1000);
		const line = `${route}: ${kb} KB in ${files.size} files, limit ${limit} KB`;
		if (kb > limit) {
			over = true;
			console.error(`${line}. Load what was added when it is first used (see this script's top).`);
		} else console.log(line);
	}
	if (over) process.exit(1);
}
