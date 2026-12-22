/**
 * What the open-data generators (`scripts/word-lists.ts`, `scripts/questions.ts`) read from
 * Wikimedia: Wikidata's query service, English Wikipedia's articles, and the page views file
 * `scripts/word-lists/views.sh` writes.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { sha256 } from './sync-utils.ts';

const USER_AGENT = 'GameWordLists/1.0 (list build script)';

export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Posts a form, waiting as long as a busy server asks before another try. */
async function post(url: string, form: Record<string, string>, accept: string): Promise<unknown> {
	for (let attempt = 1; ; attempt++) {
		const response = await fetch(url, {
			method: 'POST',
			headers: {
				Accept: accept,
				'Content-Type': 'application/x-www-form-urlencoded',
				'User-Agent': USER_AGENT
			},
			body: new URLSearchParams(form)
		});
		if (response.ok) return response.json();
		if (attempt === 4) throw new Error(`${new URL(url).host} answered ${response.status}`);
		await sleep((Number(response.headers.get('retry-after')) || 15 * attempt) * 1000);
	}
}

/** Keeps each answer in `cacheDir`, if given, and reuses it on the next run. */
function cached<T>(cacheDir: string | undefined, ask: (key: string) => Promise<T>) {
	if (cacheDir) mkdirSync(cacheDir, { recursive: true });
	return async (key: string): Promise<T> => {
		const file = cacheDir && path.join(cacheDir, `${sha256(key).slice(0, 16)}.json`);
		if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
		const answer = await ask(key);
		if (file) writeFileSync(file, JSON.stringify(answer));
		return answer;
	};
}

export type Row = Record<string, { value: string }>;

/** Asks Wikidata's query service (CC0). */
export const wikidata = (cacheDir?: string) =>
	cached(cacheDir, async (query) => {
		const json = await post(
			'https://query.wikidata.org/sparql',
			{ query },
			'application/sparql-results+json'
		);
		return (json as { results: { bindings: Row[] } }).results.bindings;
	});

/** The source text of English Wikipedia articles, by title: read to check a fact, never kept. */
export function wikipedia(cacheDir?: string) {
	const batch = cached(cacheDir, async (titles) => {
		const json = (await post(
			'https://en.wikipedia.org/w/api.php',
			{
				action: 'query',
				prop: 'revisions',
				rvprop: 'content',
				rvslots: 'main',
				titles,
				format: 'json',
				formatversion: '2'
			},
			'application/json'
		)) as {
			query: { pages: { title: string; revisions?: { slots: { main: { content: string } } }[] }[] };
		};
		return json.query.pages.map((p) => [p.title, p.revisions?.[0].slots.main.content ?? '']);
	});
	return async (titles: readonly string[]): Promise<Map<string, string>> => {
		const wanted = [...new Set(titles)].sort();
		const texts = new Map<string, string>();
		// The API answers for 50 titles at a time.
		for (let at = 0; at < wanted.length; at += 50)
			for (const [title, text] of await batch(wanted.slice(at, at + 50).join('|')))
				texts.set(title, text);
		return texts;
	};
}

export function readViews(file: string): Map<string, number> {
	const views = new Map<string, number>();
	for (const line of readFileSync(file, 'utf8').split('\n')) {
		const tab = line.indexOf('\t');
		if (tab > 0) views.set(line.slice(0, tab), Number(line.slice(tab + 1)));
	}
	return views;
}
