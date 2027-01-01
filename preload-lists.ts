import type { Plugin, Rolldown } from 'vite';

/**
 * Shorter lists of what each `import()` downloads. Beside each one, Vite writes every file the
 * imported code needs, so the browser asks for them all at once. The lists name shared files that
 * can't be missing by then: on 2026-12-31 they were 60 KB of Home's 599 KB of Brotli. This leaves
 * out the scripts that have always arrived before the `import()` runs, so nothing waits longer.
 *
 * Stylesheets stay listed: a list is what loads them, where a script missing from a list would
 * still load, only later.
 */

/** A build file's own imports, as file names. */
export interface FileImports {
	imports: readonly string[];
	dynamicImports: readonly string[];
}

/** SvelteKit loads these at every start (`nodes/0` is the root layout, `nodes/1` its error page). */
const ALWAYS = new Set(['entry/start', 'entry/app', 'nodes/0', 'nodes/1']);

/**
 * For each file, the files that have arrived by the time its code runs: what every screen loads
 * (`always`), what it imports itself, and what had arrived for every one of the files that can
 * bring it in.
 */
export function arrivedBefore(
	files: ReadonlyMap<string, FileImports>,
	always: readonly string[]
): Map<string, ReadonlySet<string>> {
	/** A file and all it imports, directly or not. */
	const withImports = (...from: string[]) => {
		const found = new Set<string>();
		for (let file = from.pop(); file !== undefined; file = from.pop()) {
			if (found.has(file)) continue;
			found.add(file);
			from.push(...(files.get(file)?.imports ?? []));
		}
		return found;
	};
	const importers = new Map<string, string[]>();
	for (const [file, { imports, dynamicImports }] of files)
		for (const target of [...imports, ...dynamicImports])
			importers.set(target, [...(importers.get(target) ?? []), file]);

	const base = withImports(...always);
	// Starts from "everything has arrived" and takes away until nothing changes, so files that
	// import each other don't count each other out.
	const everything: ReadonlySet<string> = new Set(files.keys());
	const arrived = new Map<string, ReadonlySet<string>>();
	for (const file of files.keys()) arrived.set(file, base.has(file) ? base : everything);
	const rest = [...files.keys()]
		.filter((file) => !base.has(file))
		.map((file) => ({ file, own: [...base, ...withImports(file)] }));
	for (let changed = true; changed;) {
		changed = false;
		for (const { file, own } of rest) {
			const [first, ...others] = (importers.get(file) ?? []).map((from) => arrived.get(from)!);
			const next = new Set(own);
			for (const name of first ?? []) if (others.every((other) => other.has(name))) next.add(name);
			if (next.size === arrived.get(file)!.size) continue;
			arrived.set(file, next);
			changed = true;
		}
	}
	return arrived;
}

export function preloadLists(): Plugin {
	let arrived = new Map<string, ReadonlySet<string>>();
	return {
		name: 'grim-games-preload-lists',
		apply: 'build',
		config: () => ({
			build: {
				modulePreload: {
					resolveDependencies: (_file, deps, { hostId }) =>
						deps.filter((dep) => !arrived.get(hostId)?.has(dep))
				}
			}
		}),
		// Runs before Vite's own step that writes the lists.
		generateBundle(_options, bundle) {
			const chunks = Object.values(bundle).filter(
				(file): file is Rolldown.OutputChunk => file.type === 'chunk'
			);
			const always = chunks
				.filter((chunk) => ALWAYS.has(chunk.name))
				.map((chunk) => chunk.fileName);
			// Only the app's build has them all: not the server's, the service worker's or a worker's.
			arrived =
				always.length === ALWAYS.size
					? arrivedBefore(new Map(chunks.map((chunk) => [chunk.fileName, chunk])), always)
					: new Map();
		}
	};
}
