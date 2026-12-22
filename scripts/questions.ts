/**
 * Builds the questions for Sounds Fishy from open data (Trevor, 2026-12-17: "same thing for
 * facts", "sounds fishy will have to link to it's sources"), by the recipe in
 * `scripts/questions/recipe.json`: facts with one answer from Wikidata (CC0), about things
 * well known by their English Wikipedia page views, kept only when the article the game links
 * to says the answer.
 *
 * Writes `src/lib/core/word-games/questions.json`; without --write it only prints them.
 *
 * Usage: npm run questions:generate -- --views <views.tsv> [--write] [--cache <dir>]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { QuestionKind } from '#lib/core/word-games/questions.ts';
import { asWritten, fits, givesAway, saidIn, sameFirstName, tidyName } from './lib/questions.ts';
import { option } from './lib/sync-utils.ts';
import { readViews, wikidata, wikipedia } from './lib/wikimedia.ts';
import { tidyWord, titleOf } from './lib/word-lists.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'lib', 'core', 'word-games', 'questions.json');
const inRecipe = (file: string) =>
	readFileSync(path.join(ROOT, 'scripts', 'questions', file), 'utf8');

interface Part {
	text: string;
	where: string[];
	/** The answer is words Wikidata keeps (a motto), not an item with a name of its own. */
	words?: boolean;
	about?: 'answer';
	named?: boolean;
	/** The subject is a kind of thing, not a name: the lion, carbonara. */
	common?: boolean;
	/** Leave out a stage name that keeps the person's first name. */
	firstName?: boolean;
	/** The answer is meant to sound like the subject (Glasgow, Glaswegian). */
	keepAlike?: boolean;
	minLinks?: number;
	minViews: number;
	size: number;
}
const recipe: { kinds: { id: string; name: string; parts: Part[] }[] } = JSON.parse(
	inRecipe('recipe.json')
);
const skip = new Set(inRecipe('skip.txt').match(/^Q\d+/gm));

const viewsFile = option('views');
if (!viewsFile) throw new Error('Give --views: the file scripts/word-lists/views.sh wrote');
const views = readViews(viewsFile);
const sparql = wikidata(option('cache'));
const articles = wikipedia(option('cache'));
const write = process.argv.includes('--write');

const idOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

/** Every fact of a part with exactly one answer. */
async function factsOf(part: Part) {
	const { about = 'item' } = part;
	const rows = await Promise.all(
		part.where.map((where) =>
			// In the order written: left to itself, the service starts from every article there is.
			sparql(`SELECT ?item ?article ?linked ?about (SAMPLE(?answer) AS ?said) (COUNT(DISTINCT ?answer) AS ?answers) WHERE {
  hint:Query hint:optimizer "None".
  ${where}
  ?item wikibase:sitelinks ?links. FILTER(?links >= ${part.minLinks ?? 10})
  ?article schema:about ?item. ?article schema:isPartOf <https://en.wikipedia.org/>.
  ${about === 'answer' ? '?linked schema:about ?a. ?linked schema:isPartOf <https://en.wikipedia.org/>.' : ''}
  BIND(${about === 'answer' ? '?a' : '?item'} AS ?about)
  ${part.words ? 'BIND(STR(?a) AS ?answer)' : '?a rdfs:label ?name. FILTER(LANG(?name) = "en") BIND(STR(?name) AS ?answer)'}
} GROUP BY ?item ?article ?linked ?about LIMIT 4000`)
		)
	);
	const seen = new Map<string, number>();
	const facts = rows.flat().map((row) => {
		const title = titleOf(row.article.value);
		const id = idOf(row.item.value);
		seen.set(id, (seen.get(id) ?? 0) + 1);
		return {
			id,
			subject: tidyWord(title, about === 'item'),
			views: views.get(title) ?? 0,
			answer: tidyName(row.said.value),
			one: row.answers.value === '1',
			item: idOf(row.about.value),
			article: titleOf((row.linked ?? row.article).value).replaceAll('_', ' ')
		};
	});
	// Two pets, or two classes for one company: only a fact asked once is asked at all.
	const once = new Map(facts.map((f) => [`${f.id} ${f.answer}`, f]));
	const answers = new Map<string, number>();
	for (const { id } of once.values()) answers.set(id, (answers.get(id) ?? 0) + 1);
	return [...once.values()].filter((f) => f.one && answers.get(f.id) === 1);
}

async function questionsFor(part: Part) {
	const started = Date.now();
	const facts = (await factsOf(part))
		.filter(
			(f) =>
				f.views >= part.minViews &&
				!skip.has(f.id) &&
				!skip.has(f.item) &&
				fits(f.answer) &&
				(part.keepAlike || !givesAway(f.subject, f.answer)) &&
				!(part.firstName && sameFirstName(f.subject, f.answer))
		)
		.sort((a, b) => b.views - a.views)
		.slice(0, part.size * 4);
	console.error(`  ${facts.length} facts in ${Math.round((Date.now() - started) / 1000)} s`);
	const texts = await articles(facts.map((f) => f.article));
	// An answer is asked for once: Fala was Franklin's dog, and Eleanor's.
	const asked = new Set<string>();
	return facts
		.filter((f) => saidIn(texts.get(f.article) ?? '', f.answer, part.named))
		.filter((f) => !asked.has(f.answer) && asked.add(f.answer))
		.slice(0, part.size)
		.map(({ subject, answer, item, article }) => ({
			question: part.text.replace(
				'{s}',
				part.common ? asWritten(subject, texts.get(article) ?? '') : subject
			),
			answer,
			item,
			article
		}));
}

const kinds: QuestionKind[] = [];
for (const { id, name, parts } of recipe.kinds) {
	const questions = [];
	for (const part of parts) {
		const found = await questionsFor(part);
		console.log(`${name}, "${part.text}": ${found.length}`);
		questions.push(...found);
	}
	kinds.push({ id, name, questions });
}
if (write) {
	writeFileSync(OUT, `${JSON.stringify(kinds, null, '\t')}\n`);
	console.log(`Wrote ${path.relative(ROOT, OUT)}`);
} else
	for (const { name, questions } of kinds) {
		console.log(`\n${name}`);
		for (const { question, answer } of questions) console.log(`  ${question} ${answer}`);
	}
