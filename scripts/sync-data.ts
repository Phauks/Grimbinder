/**
 * Syncs The Pandemonium Institute's toolmaker data into `static/data/`:
 *
 *   roles.json, jinxes.json, nightsheet.json   from botc-release resources/data/
 *   script-schema.json                         from botc-release (repository root)
 *   logos/<edition>.webp                       from botc-release resources/editions/<edition>/logo.webp
 *   manifest.json                              source commit, fetch date, hashes, counts
 *
 * Character icons are our own (`npm run icons:characters`), never synced from TPI.
 *
 * Everything is validated with the core parsers before anything is written, so a change
 * in TPI's format fails the sync instead of shipping data the app cannot read. Data files
 * are copied byte for byte; re-running with no upstream change leaves no diff.
 *
 * Usage: npm run sync:data [-- --ref <branch|tag|sha>] [-- --source <local botc-release checkout>]
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkScriptSchema, loadGameData } from '../src/lib/core/data/game-data.ts';
import { CHARACTER_TYPES, type CharacterType } from '../src/lib/core/data/index.ts';
import {
	checkout,
	git,
	keepIfUnchanged,
	option,
	readJson,
	sha256,
	SyncError,
	type Checkout
} from './lib/sync-utils.ts';

const REPOSITORY = 'ThePandemoniumInstitute/botc-release';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'static', 'data');

/** Output file name -> path in botc-release. */
const DATA_FILES = {
	'roles.json': 'resources/data/roles.json',
	'jinxes.json': 'resources/data/jinxes.json',
	'nightsheet.json': 'resources/data/nightsheet.json',
	'script-schema.json': 'script-schema.json'
} as const;
const LOGOS_OUT = path.join(OUT, 'logos');
/** Edition logos TPI publishes for toolmakers: the base three, shown for those scripts. */
const LOGOS_SOURCE = 'resources/editions';
const LOGO_EDITIONS = ['tb', 'bmr', 'snv'] as const;

interface FileEntry {
	source: string;
	bytes: number;
	sha256: string;
}

interface Manifest {
	source: { repository: string; commit: string; committedAt: string };
	fetchedAt: string;
	summary: {
		characters: number;
		byType: Record<CharacterType, number>;
		jinxes: number;
		firstNight: number;
		otherNight: number;
	};
	files: Record<string, FileEntry>;
}

function localSource(dir: string): Checkout {
	return {
		dir,
		repository: REPOSITORY,
		commit: git(['rev-parse', 'HEAD'], dir, 10_000),
		committedAt: git(['log', '-1', '--format=%cI'], dir, 10_000),
		cleanup: () => {}
	};
}

function main(): void {
	const sourceDir = option('source');
	const source = sourceDir
		? localSource(path.resolve(sourceDir))
		: checkout({
				repository: REPOSITORY,
				ref: option('ref') ?? 'main',
				paths: ['/resources/data/', `/${LOGOS_SOURCE}/`, '/script-schema.json']
			});
	try {
		sync(source);
	} finally {
		source.cleanup();
	}
}

function sync(source: Checkout): void {
	const upstream = (file: string) => path.join(source.dir, file);

	// 1. Validate everything before touching static/data.
	const data = loadGameData({
		roles: readJson(upstream(DATA_FILES['roles.json'])),
		jinxes: readJson(upstream(DATA_FILES['jinxes.json'])),
		nightsheet: readJson(upstream(DATA_FILES['nightsheet.json']))
	});
	checkScriptSchema(readJson(upstream(DATA_FILES['script-schema.json'])));

	const logos = LOGO_EDITIONS.map((edition) => `${LOGOS_SOURCE}/${edition}/logo.webp`);
	const missingLogos = logos.filter((file) => !existsSync(upstream(file)));
	if (missingLogos.length > 0) {
		throw new SyncError(`Expected edition logos are missing upstream: ${missingLogos.join(', ')}`);
	}

	// 2. Write data files and replace the logos folder.
	mkdirSync(OUT, { recursive: true });
	const files: Record<string, FileEntry> = {};
	for (const [name, from] of Object.entries(DATA_FILES)) {
		const bytes = readFileSync(upstream(from));
		writeFileSync(path.join(OUT, name), bytes);
		files[name] = { source: from, bytes: bytes.length, sha256: sha256(bytes) };
	}
	rmSync(LOGOS_OUT, { recursive: true, force: true });
	mkdirSync(LOGOS_OUT, { recursive: true });
	LOGO_EDITIONS.forEach((edition, i) => {
		const bytes = readFileSync(upstream(logos[i]));
		writeFileSync(path.join(LOGOS_OUT, `${edition}.webp`), bytes);
		files[`logos/${edition}.webp`] = {
			source: logos[i],
			bytes: bytes.length,
			sha256: sha256(bytes)
		};
	});

	// 3. Manifest. Kept as-is when only the commit or fetch date would change.
	const byType = Object.fromEntries(CHARACTER_TYPES.map((type) => [type, 0])) as Record<
		CharacterType,
		number
	>;
	for (const character of data.characters) byType[character.type]++;
	const manifest: Manifest = {
		source: {
			repository: source.repository,
			commit: source.commit,
			committedAt: source.committedAt
		},
		fetchedAt: new Date().toISOString(),
		summary: {
			characters: data.characters.length,
			byType,
			jinxes: data.jinxes.all.length,
			firstNight: data.nightSheet.firstNight.length,
			otherNight: data.nightSheet.otherNight.length
		},
		files
	};
	const manifestFile = path.join(OUT, 'manifest.json');
	const { content, changed } = keepIfUnchanged(manifestFile, manifest, (m) => ({
		...m,
		source: undefined,
		fetchedAt: undefined
	}));
	writeFileSync(manifestFile, content);

	const { summary } = manifest;
	console.log(
		[
			`Characters: ${summary.characters} (${CHARACTER_TYPES.map((t) => `${t} ${byType[t]}`).join(', ')})`,
			`Jinxes: ${summary.jinxes} pairs`,
			`Night sheet: first night ${summary.firstNight} steps, other nights ${summary.otherNight}`,
			changed ? 'static/data updated.' : 'No upstream data changes.'
		].join('\n')
	);
}

try {
	main();
} catch (error) {
	console.error(`\nData sync failed.\n${error instanceof Error ? error.message : String(error)}`);
	process.exit(1);
}
