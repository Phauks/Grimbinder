import { describe, expect, it } from 'vitest';
import { FONT_IDS } from '#lib/core/data/fonts.ts';
import { ENCODER } from '#lib/features/voice/captions/model-files.ts';
import { THEMES } from '#lib/ui/themes/registry.ts';
import {
	FONTS_ON_USE,
	otherBuild,
	shellBuild,
	cachedOnUse,
	iconHashes,
	parseHashes,
	precached,
	RUNTIME_CACHE,
	servedPageInstead,
	staleCaches,
	TABLE_BUILD_KEY,
	tableOfOther,
	unchanged
} from './cache-rules.ts';

describe('precached', () => {
	it('keeps what a game needs at install', () => {
		expect(precached('/_app/immutable/chunks/abc.js')).toBe(true);
		expect(precached('/_app/immutable/assets/gtcrn.CEZja-vj.wasm')).toBe(false);
		expect(precached('/_app/immutable/assets/workletProcessor.CNYDzuyz.js')).toBe(false);
		expect(precached('/_app/immutable/assets/0.css')).toBe(true);
		expect(precached('/data/roles.json')).toBe(true);
		expect(precached('/data/icons/generic/character.svg')).toBe(true);
		expect(precached('/_app/immutable/assets/inter-latin-400-normal.x1.woff2')).toBe(true);
		expect(precached('/_app/immutable/assets/inter-latin-ext-400-normal.x1.woff2')).toBe(true);
	});

	it('leaves edition icons, .woff and other font subsets for first use', () => {
		expect(precached('/data/icons/tb/imp.svg')).toBe(false);
		expect(precached('/data/flags/fr.svg')).toBe(false);
		expect(precached('/data/icons/fabled/doomsayer.svg')).toBe(false);
		expect(precached('/_app/immutable/assets/inter-latin-400-normal.x1.woff')).toBe(false);
		expect(precached('/_app/immutable/assets/inter-cyrillic-ext-400-normal.x1.woff2')).toBe(false);
		expect(precached('/_app/immutable/assets/inter-vietnamese-400-normal.x1.woff2')).toBe(false);
	});

	it('leaves the fonts no theme uses until text is set in one', () => {
		expect(precached('/_app/immutable/assets/andika-latin-400-normal.x1.woff2')).toBe(false);
		expect(precached('/_app/immutable/assets/pirata-one-latin-400-normal.x1.woff2')).toBe(false);
		expect(cachedOnUse('/_app/immutable/assets/andika-latin-400-normal.x1.woff2')).toBe(true);
		for (const id of FONTS_ON_USE) expect(FONT_IDS).toContain(id);
		const themed = new Set<string>(THEMES.flatMap((theme) => Object.values(theme.fonts)));
		expect(FONTS_ON_USE.filter((id) => themed.has(id))).toEqual([]);
	});

	it('leaves the photo text reader for the devices that use it', () => {
		expect(precached('/ocr/eng.traineddata.gz')).toBe(false);
	});

	it('leaves the PDF reader until a PDF is opened', () => {
		expect(precached('/pdf/6.5.438-1/fax.wasm')).toBe(false);
		expect(cachedOnUse('/pdf/6.5.438-1/fax.wasm')).toBe(true);
		expect(precached('/_app/immutable/assets/pdf.worker.min-CEZja-vj.js')).toBe(false);
	});

	it('leaves the coverings of the book’s other looks until one is seen', () => {
		expect(precached('/_app/immutable/assets/leather.CEZja-vj.webp')).toBe(true);
		const other = '/_app/immutable/assets/leather-midnight.CEZja-vj.webp';
		expect(precached(other)).toBe(false);
		expect(cachedOnUse(other)).toBe(true);
	});

	it('leaves what dice are painted from until there is a die', () => {
		const path = '/_app/immutable/assets/dice-marble.CEZja-vj.webp';
		expect(precached(path)).toBe(false);
		expect(cachedOnUse(path)).toBe(true);
	});

	it('leaves the code libraries’ licences until one is read', () => {
		const path = '/_app/immutable/assets/texts.CEZja-vj.json';
		expect(precached(path)).toBe(false);
		expect(cachedOnUse(path)).toBe(true);
	});

	it('stores what blur and Keep my face in the middle need once a device turns one on', () => {
		for (const path of [
			'/blur/selfie_segmenter.tflite',
			'/_app/immutable/assets/vision_wasm_internal.abc.wasm',
			'/_app/immutable/workers/segment.worker-abc.js',
			'/face/blaze_face_short_range.tflite',
			'/_app/immutable/workers/face.worker-abc.js'
		]) {
			expect(precached(path), path).toBe(false);
			expect(cachedOnUse(path), path).toBe(true);
		}
	});

	it('leaves what captions need to the people who download it', () => {
		const runtime = '/_app/immutable/assets/ort-wasm-simd-threaded.abc.wasm';
		expect(precached(ENCODER)).toBe(false);
		expect(precached(runtime)).toBe(false);
		expect(precached('/_app/immutable/workers/captions-model.worker-abc.js')).toBe(false);
		// Its worker is a script like any other: kept once used.
		expect(cachedOnUse('/_app/immutable/workers/captions-model.worker-abc.js')).toBe(true);
		expect(cachedOnUse(ENCODER)).toBe(false);
		expect(cachedOnUse(runtime)).toBe(false);
	});

	it('leaves out the Cloudflare headers file, which is never served', () => {
		expect(precached('/_headers')).toBe(false);
	});
});

describe('cachedOnUse', () => {
	it('covers icons and build files, not APIs or pages', () => {
		expect(cachedOnUse('/data/icons/tb/imp.svg')).toBe(true);
		expect(cachedOnUse('/data/flags/fr.svg')).toBe(true);
		expect(cachedOnUse('/ocr/worker.min.js')).toBe(true);
		expect(cachedOnUse('/_app/immutable/assets/inter-latin-400-normal.x1.woff')).toBe(true);
		expect(cachedOnUse('/api/health')).toBe(false);
		expect(cachedOnUse('/game/abc')).toBe(false);
	});
});

describe('staleCaches', () => {
	const keys = ['grim-games-c', 'grim-games-b', 'grim-games-a', RUNTIME_CACHE, 'other-app'];

	it('keeps the new build, the one it replaces and the runtime cache', () => {
		expect(staleCaches(keys, 'grim-games-c', 'grim-games-b')).toEqual(['grim-games-a']);
	});

	it('deletes every older build when there is no record of the previous one', () => {
		expect(staleCaches(keys, 'grim-games-c', undefined)).toEqual(['grim-games-b', 'grim-games-a']);
	});

	it('leaves caches that are not ours', () => {
		expect(staleCaches(['other-app'], 'grim-games-c', undefined)).toEqual([]);
	});
});

describe('unchanged', () => {
	it('keeps any copy of a build file, since its name carries its content hash', () => {
		expect(unchanged('/_app/immutable/chunks/abc.js', {}, {})).toBe(true);
	});

	it('keeps other files only when both builds give the same hash', () => {
		expect(
			unchanged('/data/roles.json', { '/data/roles.json': 'a' }, { '/data/roles.json': 'a' })
		).toBe(true);
		expect(
			unchanged('/data/roles.json', { '/data/roles.json': 'b' }, { '/data/roles.json': 'a' })
		).toBe(false);
		expect(unchanged('/data/roles.json', { '/data/roles.json': 'a' }, {})).toBe(false);
		expect(unchanged('/', {}, {})).toBe(false);
	});
});

describe('parseHashes', () => {
	it('keeps only string hashes', () => {
		expect(parseHashes({ '/a.json': 'x1', '/b.json': 3 })).toEqual({ '/a.json': 'x1' });
		expect(parseHashes(null)).toEqual({});
	});
});

describe('iconHashes', () => {
	it('keeps only the character icons', () => {
		const icon = { '/data/icons/tb/imp.svg': 'a1' };
		expect(iconHashes({ ...icon, '/data/roles.json': 'b2', build: 'v1' })).toEqual(icon);
	});
});

const BUILD = 'v0.1.0 · abc1234 · beta · beta · built 2026-11-16T22:00:00Z';

describe('shellBuild', () => {
	it('reads the build app.html stamps on the page, HTML entities and all', () => {
		expect(shellBuild(`<script src="/boot-failure.js" data-build="${BUILD}"></script>`)).toBe(
			BUILD
		);
		expect(shellBuild('<x data-build="a &amp; b &quot;c&quot;">')).toBe('a & b "c"');
		expect(shellBuild('<html></html>')).toBeUndefined();
	});
});

// Cloudflare takes seconds to bring a deploy everywhere, so an install can fetch the next
// deploy's files; they are not stored with this build.
describe('otherBuild', () => {
	const build = { version: BUILD, hashes: { '/data/a.json': '0123456789abcdef' } };

	it('names a page made by another build', () => {
		expect(otherBuild('/', { html: `<x data-build="${BUILD}">` }, build)).toBeUndefined();
		expect(otherBuild('/', { html: '<x data-build="v0.1.0 · def5678">' }, build)).toBe(
			'/: made by v0.1.0 · def5678'
		);
		expect(otherBuild('/', { html: '<html></html>' }, build)).toBeUndefined();
	});

	it('names a data file whose content is not the one this build published', () => {
		expect(otherBuild('/data/a.json', { hash: '0123456789abcdef' }, build)).toBeUndefined();
		expect(otherBuild('/data/a.json', { hash: 'ffffffffffffffff' }, build)).toBe(
			'/data/a.json: content of another build'
		);
		expect(otherBuild('/data/b.json', { hash: 'ffffffffffffffff' }, build)).toBeUndefined();
	});
});

// 2026-12-31: an install that got the last build's table of names downloaded every file again.
describe('tableOfOther', () => {
	it('names the build a table was made by when it is another', () => {
		expect(tableOfOther({ '/a.js': 1, [TABLE_BUILD_KEY]: BUILD }, BUILD)).toBeUndefined();
		expect(tableOfOther({ '/a.js': 1, [TABLE_BUILD_KEY]: 'v0.1.0 · def5678' }, BUILD)).toBe(
			'v0.1.0 · def5678'
		);
		for (const table of [{}, null, undefined, { '/a.js': 1 }])
			expect(tableOfOther(table, BUILD)).toBeUndefined();
	});
});

// The Worker answers a missing file with the app's page (worker/app-page.ts).
describe('servedPageInstead', () => {
	it('names the app page answered for a missing build file', () => {
		expect(servedPageInstead('/_app/immutable/chunks/a.js', 'text/html; charset=utf-8')).toBe(true);
		expect(servedPageInstead('/data/roles.json', 'text/html')).toBe(true);
	});

	it('keeps the file itself, and the page where the page was asked for', () => {
		expect(servedPageInstead('/_app/immutable/chunks/a.js', 'text/javascript')).toBe(false);
		expect(servedPageInstead('/_app/immutable/chunks/a.js', null)).toBe(false);
		expect(servedPageInstead('/', 'text/html')).toBe(false);
		expect(servedPageInstead('/offline.html', 'text/html')).toBe(false);
	});
});
