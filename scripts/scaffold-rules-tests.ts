/**
 * Adds the missing tests (M100): a tests file for each official character that has none
 * (src/lib/core/data/rules/<id>.tests.json), and a test for each jinx that no test names, in
 * the tests file of the character whose rules hold the jinx (else the first of the two by id).
 * Each new test waits until someone writes it; existing tests are never touched, so run it
 * after a data sync adds a character or jinx, then write the tests.
 *
 *   npm run scaffold:rules-tests                      one generic test to write per character
 *   npm run scaffold:rules-tests -- --fetch-examples  one test per wiki example, fetched live
 *   npm run scaffold:rules-tests -- --examples <file> test names from a local JSON file,
 *                                                     { "<characterId>": ["short gist", ...] }
 *
 * `--fetch-examples` reads each new character's wiki page through the MediaWiki API and only
 * counts its examples (titles "Example 1", "Example 2", ...); no wiki text is written. An
 * `--examples` file holds titles you paraphrased yourself; keep it out of the repository.
 * If the wiki can't be reached, the generic test is used.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { format, resolveConfig } from 'prettier';
import { pairKey } from '../src/lib/core/data/parse.ts';
import { ROOT, readGameData, readItemTestFiles } from './lib/game-data-files.ts';
import {
	ITEM_TESTS_DIR,
	readItemTests,
	renderCharacterTests,
	renderJinxTest,
	WIKI_BASE
} from './lib/rules-tests.ts';

function option(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`);
	if (i === -1) return undefined;
	const value = process.argv[i + 1];
	if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
	return value;
}

async function wikiApi(params: Record<string, string>): Promise<unknown> {
	const url = new URL('api.php', WIKI_BASE);
	for (const [key, value] of Object.entries({ ...params, format: 'json', formatversion: '2' })) {
		url.searchParams.set(key, value);
	}
	const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
	if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
	return response.json();
}

/** Number of examples on a character's wiki page (each is a `<div class='example'>`). */
async function fetchExampleCount(name: string): Promise<number> {
	const page = name.replace(/ /g, '_');
	const sections = (await wikiApi({ action: 'parse', page, prop: 'sections' })) as {
		parse?: { sections?: { line: string; index: string }[] };
	};
	const examples = sections.parse?.sections?.find((s) => s.line.trim() === 'Examples');
	if (!examples) return 0;
	const section = (await wikiApi({
		action: 'parse',
		page,
		prop: 'wikitext',
		section: examples.index
	})) as { parse?: { wikitext?: string } };
	return section.parse?.wikitext?.match(/class\s*=\s*["']example["']/g)?.length ?? 0;
}

/** Whether `owner`'s rules file holds a jinx with `partner`. */
function holdsJinx(owner: string, partner: string): boolean {
	const file = path.join(ROOT, ITEM_TESTS_DIR, `${owner}.json`);
	if (!existsSync(file)) return false;
	const rules = JSON.parse(readFileSync(file, 'utf8')) as { jinxes?: Record<string, unknown> };
	return rules.jinxes?.[partner] !== undefined;
}

async function main(): Promise<void> {
	const data = readGameData();
	const examplesFile = option('examples');
	const examples: Record<string, string[]> = examplesFile
		? JSON.parse(readFileSync(path.resolve(examplesFile), 'utf8'))
		: {};
	const fetchExamples = process.argv.includes('--fetch-examples');

	const existing = readItemTestFiles(ITEM_TESTS_DIR);
	const files = new Map<string, { tests: unknown[] }>();
	const fileOf = (id: string) => {
		let file = files.get(id);
		if (!file) {
			const json = existing.get(id);
			file = json === undefined ? { tests: [] } : (JSON.parse(json) as { tests: unknown[] });
			files.set(id, file);
		}
		return file;
	};

	let wikiReachable = fetchExamples;
	const created = { characters: 0, jinxes: 0 };
	for (const character of data.characters) {
		if (existing.has(character.id)) continue;
		let titles = examples[character.id];
		if (!titles && wikiReachable) {
			try {
				const count = await fetchExampleCount(character.name);
				titles = Array.from({ length: count }, () => '');
			} catch (error) {
				console.warn(`Wiki not reachable, using a generic test from now on: ${String(error)}`);
				wikiReachable = false;
			}
		}
		fileOf(character.id).tests.unshift(...renderCharacterTests(character, titles).tests);
		created.characters++;
	}

	const named = new Set<string>();
	for (const [id, json] of existing) {
		const file = readItemTests(json);
		if (typeof file === 'string') continue;
		for (const t of file.tests) if (t.jinx) named.add(pairKey(id, t.jinx));
	}
	for (const { characters } of data.jinxes.all) {
		if (named.has(pairKey(...characters))) continue;
		const [a, b] = [...characters].sort();
		const [owner, partner] = !holdsJinx(a, b) && holdsJinx(b, a) ? [b, a] : [a, b];
		fileOf(owner).tests.push(renderJinxTest(data.byId.get(owner)!, data.byId.get(partner)!));
		created.jinxes++;
	}

	for (const [id, file] of files) {
		const full = path.join(ROOT, ITEM_TESTS_DIR, `${id}.tests.json`);
		const config = await resolveConfig(full);
		writeFileSync(full, await format(JSON.stringify(file), { ...config, filepath: full }));
	}
	console.log(
		`Added tests to write for ${created.characters} character(s) and ${created.jinxes} jinx(es). ` +
			`Existing tests were left unchanged.`
	);
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
});
