/**
 * Builds the generated word lists for the secret word games from open data (Trevor,
 * 2026-12-18: "Yes, build it with all fixes"), by the recipe in `scripts/word-lists/recipe.json`:
 *
 *   Wikidata (CC0)       the candidates in each category: films, singers, cities ...
 *   WordNet              the everyday words: animals, food, around the house ...
 *   Wikimedia page views how well known each candidate is: its English Wikipedia article's
 *                        views in one month, from the public dump (`scripts/word-lists/views.sh`)
 *
 * Writes `src/lib/core/word-games/generated-lists.json` (the words the app ships) and
 * `scripts/word-lists/sources.json` (where each word came from and its views, for review).
 * Without --write it only prints what it would write.
 *
 * Usage: npm run words:generate -- --views <views.tsv> [--month YYYY-MM] [--write]
 *        [--cache <dir>]   keep each Wikidata answer in <dir> and reuse it on the next run
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
	rank,
	readSenses,
	readTags,
	readSynsets,
	synsetOf,
	tidyWord,
	titleOf,
	wordsUnder,
	type Candidate,
	type Ranked
} from './lib/word-lists.ts';
import { option, sha256 } from './lib/sync-utils.ts';
import { BRAND } from '#lib/core/brand.ts';
import { GRID_SIZE } from '#lib/core/word-games/imposter.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECIPE = path.join(ROOT, 'scripts', 'word-lists', 'recipe.json');
const BLOCKLIST = path.join(ROOT, 'scripts', 'word-lists', 'blocklist.txt');
const OUT = path.join(ROOT, 'src', 'lib', 'core', 'word-games', 'generated-lists.json');
const SOURCES = path.join(ROOT, 'scripts', 'word-lists', 'sources.json');
const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = `WordLists/1.0 (https://github.com/${BRAND.githubRepo})`;
/** Candidates fetched per query, most Wikipedia editions first, before ranking by views. */
const QUERY_LIMIT = 2000;

interface Recipe {
	blockGenres: string[];
	wikidata: {
		id: string;
		name: string;
		where: string[];
		minLinks: number;
		minViews: number;
		size: number;
		/** Also leave out a shortlisted item that matches one of these, such as a politician. */
		exclude?: string[];
		/** Leave ", State" off a place's title. */
		dropRegion?: boolean;
		/** Leave out a word an earlier list already has, such as a singer among the actors. */
		notIn?: string[];
	}[];
	wordnet: {
		id: string;
		name: string;
		roots: string[];
		minDepth: number;
		/** How often the word's first sense must be tagged in WordNet's sample texts. */
		minTags: number;
		minViews: number;
		size: number;
	}[];
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function sparql(query: string): Promise<Record<string, { value: string }>[]> {
	const cached = cacheDir && path.join(cacheDir, `${sha256(query).slice(0, 16)}.json`);
	if (cached && existsSync(cached)) return JSON.parse(readFileSync(cached, 'utf8'));
	for (let attempt = 1; ; attempt++) {
		const response = await fetch(ENDPOINT, {
			method: 'POST',
			headers: {
				Accept: 'application/sparql-results+json',
				'Content-Type': 'application/x-www-form-urlencoded',
				'User-Agent': USER_AGENT
			},
			body: new URLSearchParams({ query })
		});
		if (response.ok) {
			const rows = (await response.json()).results.bindings;
			if (cached) writeFileSync(cached, JSON.stringify(rows));
			return rows;
		}
		if (attempt === 4) throw new Error(`Wikidata answered ${response.status}`);
		// The query service asks for a pause on 429, in seconds.
		const wait = Number(response.headers.get('retry-after')) || 15 * attempt;
		await sleep(wait * 1000);
	}
}

function partQuery(where: string, minLinks: number): string {
	return `SELECT DISTINCT ?item ?article ?links WHERE {
  ${where}
  ?item wikibase:sitelinks ?links. FILTER(?links >= ${minLinks})
  ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.
} ORDER BY DESC(?links) LIMIT ${QUERY_LIMIT}`;
}

/**
 * The shortlisted items to leave out: a blocked genre, or a match for one of the list's own
 * `exclude` patterns. Asked of the short list only: the same filters inside each category's
 * query make the big ones time out.
 */
async function blockedItems(
	ids: readonly string[],
	blockGenres: readonly string[],
	exclude: readonly string[] = []
) {
	const patterns = [
		`VALUES ?genre { ${blockGenres.map((g) => `wd:${g}`).join(' ')} } ?item wdt:P136 ?genre.`,
		...exclude
	];
	if (ids.length === 0) return new Set<string>();
	const rows = await sparql(`SELECT DISTINCT ?item WHERE {
  VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
  ${patterns.map((p) => `{ ${p} }`).join(' UNION ')}
}`);
	return new Set(rows.map((row) => row.item.value.slice(row.item.value.lastIndexOf('/') + 1)));
}

async function wikidataCandidates(list: Recipe['wikidata'][number]) {
	const candidates: Candidate[] = [];
	for (const where of list.where) {
		const started = Date.now();
		const rows = await sparql(partQuery(where, list.minLinks)).catch((error) => {
			throw new Error(`${list.name}, query "${where}": ${error.message}`);
		});
		console.error(
			`  ${list.id}: ${rows.length} from "${where}" in ${Math.round((Date.now() - started) / 1000)} s`
		);
		for (const row of rows) {
			const title = titleOf(row.article.value);
			candidates.push({
				word: tidyWord(title, list.dropRegion),
				title,
				id: row.item.value.slice(row.item.value.lastIndexOf('/') + 1)
			});
		}
		await sleep(2000);
	}
	return candidates;
}

function readViews(file: string): Map<string, number> {
	const views = new Map<string, number>();
	for (const line of readFileSync(file, 'utf8').split('\n')) {
		const tab = line.indexOf('\t');
		if (tab > 0) views.set(line.slice(0, tab), Number(line.slice(tab + 1)));
	}
	return views;
}

function wordnet() {
	const dict = path.join(
		path.dirname(createRequire(import.meta.url).resolve('wordnet-db')),
		'dict'
	);
	return {
		synsets: readSynsets(readFileSync(path.join(dict, 'data.noun'), 'utf8')),
		senses: readSenses(readFileSync(path.join(dict, 'index.noun'), 'utf8')),
		tags: readTags(readFileSync(path.join(dict, 'index.sense'), 'utf8'))
	};
}

const viewsFile = option('views');
if (!viewsFile) throw new Error('Give --views: the file scripts/word-lists/views.sh wrote');
const month = option('month') ?? 'unknown';
const write = process.argv.includes('--write');
const cacheDir = option('cache');
if (cacheDir) mkdirSync(cacheDir, { recursive: true });

const recipe: Recipe = JSON.parse(readFileSync(RECIPE, 'utf8'));
const block = new Set(
	readFileSync(BLOCKLIST, 'utf8')
		.split('\n')
		.map((line) => line.replace(/#.*/, '').trim().toLowerCase())
		.filter(Boolean)
);
const views = readViews(viewsFile);
const lists: { id: string; name: string; ranked: Ranked[] }[] = [];

for (const list of recipe.wikidata) {
	// Rank twice the list's size, drop the blocked genres, then keep the best-known.
	const shortlist = rank(await wikidataCandidates(list), views, {
		...list,
		size: list.size * 2,
		block
	});
	const blocked = await blockedItems(
		shortlist.flatMap((r) => (r.id ? [r.id] : [])),
		recipe.blockGenres,
		list.exclude
	);
	const taken = new Set(
		lists
			.filter(({ id }) => list.notIn?.includes(id))
			.flatMap(({ ranked }) => ranked.map((r) => r.word.toLowerCase()))
	);
	const ranked = shortlist
		.filter((r) => (!r.id || !blocked.has(r.id)) && !taken.has(r.word.toLowerCase()))
		.slice(0, list.size);
	console.log(`${list.name}: ${ranked.length}`);
	lists.push({ id: list.id, name: list.name, ranked });
}
const { synsets, senses, tags } = wordnet();
for (const list of recipe.wordnet) {
	const roots = list.roots.map((root) => synsetOf(senses, root));
	const known = (word: string) =>
		(tags.get(`${word} ${senses.get(word)?.[0]}`) ?? 0) >= list.minTags;
	const candidates = wordsUnder(synsets, senses, roots, list.minDepth)
		.filter(known)
		.map((word) => {
			const tidy = tidyWord(word);
			return { word: tidy, title: tidy.replaceAll(' ', '_') };
		});
	const ranked = rank(candidates, views, { ...list, block });
	console.log(`${list.name}: ${ranked.length}`);
	lists.push({ id: list.id, name: list.name, ranked });
}

// A list too short for Imposter's word grid is left out until a later month fills it.
for (const { name, ranked } of lists)
	if (ranked.length < GRID_SIZE) console.log(`${name}: left out, under ${GRID_SIZE} words`);
const kept = lists.filter(({ ranked }) => ranked.length >= GRID_SIZE);
const generated = kept.map(({ id, name, ranked }) => ({
	id,
	name,
	words: ranked.map((r) => r.word)
}));
const sources = {
	note: 'Where each generated word came from: its Wikidata item (or WordNet) and its English Wikipedia views that month.',
	month,
	lists: Object.fromEntries(
		kept.map(({ id, ranked }) => [id, ranked.map((r) => [r.word, r.id ?? 'WordNet', r.views])])
	)
};
if (write) {
	writeFileSync(OUT, `${JSON.stringify(generated, null, '\t')}\n`);
	writeFileSync(SOURCES, `${JSON.stringify(sources, null, '\t')}\n`);
	console.log(`Wrote ${path.relative(ROOT, OUT)} and ${path.relative(ROOT, SOURCES)}`);
} else {
	for (const { name, words } of generated)
		console.log(`\n${name}: ${words.slice(0, 30).join(', ')}`);
}
