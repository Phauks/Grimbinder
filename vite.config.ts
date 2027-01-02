import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import Icons from 'unplugin-icons/vite';
import type { Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { PDF_FILES } from './scripts/lib/pdf-files.ts';
import { PDF_FILES_AT } from './src/lib/ui/pdf/pdf-files.ts';
import fs from 'node:fs';
import path from 'node:path';
import { readBuildInfo, readCommits, readHistory, supersedingCommit } from './build-info.ts';
import {
	describeChunks,
	PRECACHE_CHUNKS_PATH,
	REBUILDABLE
} from './src/lib/features/offline/chunk-renames.ts';
import { TABLE_BUILD_KEY } from './src/lib/features/offline/cache-rules.ts';
import { CHANGE_HISTORY_PATH } from './src/lib/features/about/changelog.ts';
import { chromiumPath } from './scripts/lib/chromium-path.ts';
import { sentSize } from './scripts/lib/sent-size.ts';
import { guideTexts } from './guide-texts.ts';
import { preloadLists } from './preload-lists.ts';
import { wordingByModule } from './wording-by-module.ts';
import { svelteNestedFlush } from './svelte-nested-flush.ts';
import { workerTests } from './worker/testing/vitest-project.ts';

// Lets sandboxes with a preinstalled Chromium skip `playwright install`.
const executablePath = chromiumPath();

const buildInfo = readBuildInfo();
// One line naming the build, in the same format as describeBuild() in
// src/lib/features/about/report-issue.ts. It is also SvelteKit's version name, so app.html's
// boot-failure screen can show it (%sveltekit.version%) without the app bundle; the service
// worker's cache name and `version` from $app/env change with every build, as before.
const buildLine = `v${buildInfo.version} · ${buildInfo.commit.slice(0, 7)} · ${buildInfo.branch} · ${buildInfo.channel} · built ${buildInfo.builtAt}`;

/**
 * Publishes `/build-notes.json` with the build's recent commits, which an older build's
 * update prompt fetches to show what changed (src/lib/features/about/update-notes.ts).
 * It is not in the service worker's precache, so the prompt always reaches the network.
 */
function buildNotes(): Plugin {
	let ssr = false;
	return {
		name: 'grim-games-build-notes',
		apply: 'build',
		configResolved(config) {
			ssr = !!config.build.ssr;
		},
		generateBundle() {
			if (ssr) return;
			this.emitFile({
				type: 'asset',
				fileName: 'build-notes.json',
				source: JSON.stringify({ commit: buildInfo.commit, commits: readCommits() })
			});
		}
	};
}

/**
 * Publishes `/change-history.json`, every merged change, which the Changelog page fetches when it
 * opens. It was in that page's code until 2026-12-31, and every update sent all of it again
 * (0.13 MB). Not in the service worker's precache.
 */
function changeHistory(): Plugin {
	let ssr = false;
	const source = () => JSON.stringify(readHistory(process.env, buildInfo.branch));
	return {
		name: 'grim-games-change-history',
		configResolved(config) {
			ssr = !!config.build.ssr;
		},
		configureServer(server) {
			server.middlewares.use(CHANGE_HISTORY_PATH, (_, res) => {
				res.setHeader('Content-Type', 'application/json');
				res.end(source());
			});
		},
		generateBundle() {
			if (ssr) return;
			this.emitFile({
				type: 'asset',
				fileName: CHANGE_HISTORY_PATH.slice(1),
				source: source()
			});
		}
	};
}

/**
 * Fails a Workers Build whose branch has moved on since it started, so Workers Builds never
 * deploys it over the newer commit's build (build-info.ts). Asked at the end of each of the
 * build's passes, so the last answer comes as late as the build can give it.
 */
function skipSuperseded(): Plugin {
	return {
		name: 'grim-games-skip-superseded',
		apply: 'build',
		closeBundle() {
			const tip = supersedingCommit(process.env, buildInfo);
			if (tip)
				throw new Error(
					`Not deployed: ${buildInfo.branch} has moved on to ${tip.slice(0, 7)}, whose build deploys instead of ${buildInfo.commit.slice(0, 7)}.`
				);
		}
	};
}

/**
 * Publishes `/precache-sizes.json`: the bytes sent for every file the client build and `static/`
 * hold (sent-size.ts), so a new build's service worker can tell open pages "2.4 MB of 6.1 MB" while it stores
 * itself (src/lib/features/about/update-progress.ts; Trevor, 2026-10-18). Only the client
 * build has `_app/immutable/` files, so the server and service worker builds write nothing.
 */
function precacheSizes(): Plugin {
	let staticDir = '';
	return {
		name: 'grim-games-precache-sizes',
		apply: 'build',
		configResolved(config) {
			staticDir = path.resolve(config.root, 'static');
		},
		// After writing, so the sizes are of the files as served.
		writeBundle(options, bundle) {
			// Source maps are fetched only to explain a problem, never stored (source-stack.ts).
			const files = Object.keys(bundle).filter((file) => !file.endsWith('.map'));
			if (!options.dir || !files.some((file) => file.startsWith('_app/immutable/'))) return;
			const sizes: Record<string, number> = {};
			const sent = (full: string) => sentSize(full, fs.readFileSync(full));
			for (const file of files) {
				const full = path.join(options.dir, file);
				if (fs.existsSync(full)) sizes[`/${file}`] = sent(full);
			}
			if (fs.existsSync(staticDir))
				for (const entry of fs.readdirSync(staticDir, { recursive: true, withFileTypes: true }))
					if (entry.isFile()) {
						const full = path.join(entry.parentPath, entry.name);
						sizes[`/${path.relative(staticDir, full).split(path.sep).join('/')}`] = sent(full);
					}
			// Each table names the build it describes, so an install can tell it from another deploy's.
			const publish = (file: string, table: object) =>
				fs.writeFileSync(
					path.join(options.dir!, file),
					JSON.stringify({ ...table, [TABLE_BUILD_KEY]: buildLine })
				);
			publish('precache-sizes.json', sizes);
			// Content hashes of the files without one in their name, so the next build's service
			// worker keeps the ones that did not change (src/lib/features/offline/cache-rules.ts).
			const hashes: Record<string, string> = {};
			for (const file of Object.keys(sizes))
				if (!file.startsWith('/_app/immutable/')) {
					const full = fs.existsSync(path.join(options.dir, file))
						? path.join(options.dir, file)
						: path.join(staticDir, file);
					hashes[file] = createHash('sha256')
						.update(fs.readFileSync(full))
						.digest('hex')
						.slice(0, 16);
				}
			publish('precache-hashes.json', hashes);
			// What the next build's service worker needs to rebuild a file that was only renamed
			// from the copy this build stored (src/lib/features/offline/chunk-renames.ts).
			const built = Object.keys(sizes).filter((file) => file.startsWith('/_app/immutable/'));
			const texts: Record<string, string> = {};
			for (const file of built)
				if (REBUILDABLE.test(file))
					texts[file] = fs.readFileSync(path.join(options.dir, file), 'utf8');
			const chunks = describeChunks(texts, built, (text) =>
				createHash('sha256').update(text).digest('hex').slice(0, 16)
			);
			publish(PRECACHE_CHUNKS_PATH.slice(1), chunks);
		}
	};
}

/**
 * The phone's own text reader for Take a photo (plan M54, Trevor 2026-11-05: "build it into
 * the app for local analysis"): Tesseract.js's worker, its WebAssembly core (one per kind of
 * device: plain, SIMD, relaxed SIMD) and its English data, served at `/ocr/`. Not precached:
 * a device downloads them the first time it reads a photo, about 6 MB, and keeps them
 * (src/lib/features/offline/cache-rules.ts).
 */
const OCR_FILES: Record<string, string> = {
	'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
	'tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
	'tesseract-core-simd-lstm.wasm.js':
		'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
	'tesseract-core-relaxedsimd-lstm.wasm.js':
		'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
	'eng.traineddata.gz': 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
};

/** Each file under `ocr/`, and under `pdf/` the PDF reader's own (scripts/lib/pdf-files.ts). */
const filesOnUse = (root: string): Record<string, string> => ({
	...Object.fromEntries(Object.entries(OCR_FILES).map(([name, file]) => [`/ocr/${name}`, file])),
	...Object.fromEntries(
		Object.entries(PDF_FILES).flatMap(([name, from]) =>
			fs.statSync(path.resolve(root, from)).isFile()
				? [[PDF_FILES_AT + name, from]]
				: fs
						.readdirSync(path.resolve(root, from))
						.filter((file) => /\.(bcmap|pfb|ttf)$/.test(file))
						.map((file) => [`${PDF_FILES_AT}${name}/${file}`, `${from}/${file}`])
		)
	)
});

function onUseFiles(): Plugin {
	let ssr = false;
	let root = '';
	return {
		name: 'grim-games-on-use-files',
		configResolved(config) {
			ssr = !!config.build.ssr;
			root = config.root;
		},
		configureServer(server) {
			const files = filesOnUse(root);
			server.middlewares.use((req, res, next) => {
				const file = files[(req.url ?? '').split('?')[0]];
				if (!file) return next();
				res.setHeader(
					'Content-Type',
					file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'
				);
				fs.createReadStream(path.resolve(root, file)).pipe(res);
			});
		},
		generateBundle() {
			if (ssr) return;
			for (const [name, file] of Object.entries(filesOnUse(root)))
				this.emitFile({
					type: 'asset',
					fileName: name.slice(1),
					source: fs.readFileSync(path.resolve(root, file))
				});
		}
	};
}

// The lint rules' tests (scripts/lint): each lints with the whole type-aware ESLint.
const lintTests = 'scripts/lint/*.test.ts';

// fengari (core/tabletop-simulator/scripts) writes 10 / 2 as "5", as Tabletop Simulator does.
const luaNumbers = JSON.stringify({ LUA_COMPAT_FLOATSTRING: true });

export default defineConfig({
	build: {
		// A map beside each built file, so an error report can name the source file, line and
		// function instead of a minified chunk (src/lib/features/errors/source-stack.ts). Hidden:
		// the files don't point at them, so browsers never download them; and without the
		// source text, only names and positions, which the public repository already shows.
		sourcemap: 'hidden',
		rollupOptions: {
			output: {
				sourcemapExcludeSources: true,
				// Files name what they share by its own name, not by letters given out in order. With
				// letters, one new export re-lettered the rest, and every file importing from that one
				// changed: one merge's update downloaded 171 files, 1.2 MB of Brotli, against 76 and
				// 0.75 MB with names (2026-12-23). Costs a first visit about 4% more.
				minifyInternalExports: false
			},
			// Core is pure TypeScript: loading one of its files does nothing by itself. Told so, the
			// bundler gives a screen only the core files it uses, not everything an `index.ts` lists.
			treeshake: {
				moduleSideEffects: (id) => (id.includes('/src/lib/core/') ? false : undefined)
			}
		}
	},
	define: {
		__BUILD_INFO__: JSON.stringify(buildInfo),
		'process.env.FENGARICONF': JSON.stringify(luaNumbers)
	},
	plugins: [
		svelteNestedFlush(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Prerendered SPA served as Workers static assets; unknown paths fall back to
			// index.html (worker/app-page.ts).
			adapter: adapter({ fallback: 'index.html' }),
			// Most e2e areas test the app built as one file (all but `deployedBuild` in e2e/areas.ts): each
			// test opens it cold, and New game's 258 code files and 78 stylesheets took twice as long to
			// load (2.0 s against 1.0 s with two tests at once, 2026-12-22). Never set for a deploy.
			output: { bundleStrategy: process.env.E2E_ONE_FILE ? 'single' : 'split' },
			// Content Security Policy (security sweep, Trevor 2026-10-31): only our own scripts run.
			// Pages are prerendered, so SvelteKit writes it as a meta tag with the hash of its own
			// start-up script; app.html's boot-failure script is a file (static/boot-failure.js) for
			// that reason. Images and fetches may come from any https site (custom character art,
			// script links, the wiki); `blob:` workers are modern-screenshot's. A new kind of outside
			// source needs a line here: e2e/csp.e2e.ts fails on anything blocked.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					// WebAssembly may be compiled (Strong noise removal, voice/voice-filter.ts), still only
					// from files of ours; this allows no `eval` of script text.
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:', 'https:'],
					'font-src': ['self'],
					'connect-src': ['self', 'https:', 'wss:'],
					'media-src': ['self', 'blob:'],
					'frame-src': ['self'],
					'worker-src': ['self', 'blob:'],
					'manifest-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			},
			version: { name: buildLine }
		}),
		// Compiles `~icons/<set>/<name>` imports into Svelte components at build time, so icons
		// are bundled and work offline (src/lib/ui/icons, scripts/generate-icons.ts).
		Icons({ compiler: 'svelte' }),
		wordingByModule(),
		guideTexts(),
		preloadLists(),
		buildNotes(),
		changeHistory(),
		onUseFiles(),
		precacheSizes(),
		skipSuperseded()
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright({ launchOptions: { executablePath } }),
						instances: [{ browser: 'chromium', headless: true }]
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					env: { FENGARICONF: luaNumbers },
					include: ['{src,scripts}/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}', lintTests]
				}
			},

			{
				// One process for all of them, after the rest, so ESLint reads the app's types once
				// instead of once a file (17 times on 2026-12-23, two thirds of all test time).
				extends: './vite.config.ts',
				test: {
					name: 'lint',
					environment: 'node',
					include: [lintTests],
					isolate: false,
					maxWorkers: 1,
					sequence: { groupOrder: 1 }
				}
			},

			// The server's own tests, inside Cloudflare's runtime (worker/testing/).
			workerTests
		]
	}
});
