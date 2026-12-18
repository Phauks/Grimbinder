/**
 * Shared by `scaffold-rules-tests.ts` and `check-rules-coverage.ts`: where each official
 * character's tests file lives (`src/lib/core/data/rules/<id>.tests.json`, M100), the wiki URLs
 * its tests cite, what a new one looks like, and the coverage check itself.
 *
 * Everything here is pure (no file system), so the checker can be unit-tested on fixtures.
 */
import { pairKey } from '../../src/lib/core/data/parse.ts';
import type { Character, CharacterId, Jinx } from '../../src/lib/core/data/types.ts';

export const WIKI_BASE = 'https://wiki.bloodontheclocktower.com/';
/** Where each character's own tests file lives (`<id>.tests.json`), beside its rules. */
export const ITEM_TESTS_DIR = 'src/lib/core/data/rules';

/**
 * The wiki page title for a character is its name with spaces as underscores; the wiki has a
 * page for every official character under exactly that name (checked against the wiki's
 * `allpages` list, 2026-10-15). Apostrophes are percent-encoded as MediaWiki does in its own
 * links (`Lil%27_Monsta`), hyphens stay (`Al-Hadikhia`, `Pit-Hag`).
 */
export function wikiUrl(pageName: string): string {
	const title = pageName.replace(/ /g, '_');
	return WIKI_BASE + encodeURIComponent(title).replace(/'/g, '%27');
}

/** Spellings of a page's URL that a test may use to cite it (encoded or not). */
function wikiUrlVariants(pageName: string): string[] {
	const encoded = wikiUrl(pageName);
	const literal = WIKI_BASE + pageName.replace(/ /g, '_');
	return encoded === literal ? [encoded] : [encoded, literal];
}

export function citesPage(source: string, pageName: string): boolean {
	return wikiUrlVariants(pageName).some((url) => source.includes(url));
}

/** What the coverage check reads from a tests file. */
export interface ItemTestsSummary {
	/** Each test's `source`, `jinx` and `waits`. */
	tests: { name: string; source?: string; jinx?: string; waits?: string }[];
}

/** A tests file's tests, or a problem when it is not one. */
export function readItemTests(json: string): ItemTestsSummary | string {
	let raw: unknown;
	try {
		raw = JSON.parse(json);
	} catch (error) {
		return `not JSON (${error instanceof Error ? error.message : String(error)})`;
	}
	const tests = (raw as { tests?: unknown } | null)?.tests;
	if (!Array.isArray(tests)) return 'no tests list';
	return { tests: tests as ItemTestsSummary['tests'] };
}

/** The group for a test waiting on the engine whose note names no plan ID. */
const NO_PLAN = 'no plan ID yet';

/** A test written but waiting on the engine (`waits`), and the plan ID that owns its gap. */
export interface EngineGap {
	title: string;
	/** The owning plan ID (`M9`, `M15a`), `bug`, `unplanned`, or undefined when it names none. */
	gap: string | undefined;
	/** What the engine is missing. */
	needs: string;
}

/** Every test in a tests file waiting on the engine: `"waits": "M15a: what it needs"`. */
export function engineGaps(json: string): EngineGap[] {
	const file = readItemTests(json);
	if (typeof file === 'string') return [];
	return file.tests.flatMap((t) => {
		if (!t.waits) return [];
		const m = /^\s*(M\d+[a-z]*|L\d+|bug|unplanned)\b[:,]?\s*(.*)$/s.exec(t.waits);
		return [{ title: t.name, gap: m?.[1], needs: (m?.[2] ?? t.waits).trim() }];
	});
}

/** `M9 36, M15k 13, ..., no plan ID yet 5`: how many waiting tests each plan ID owns. */
export function gapCounts(files: Iterable<string>): string {
	const counts = new Map<string, number>();
	for (const json of files) {
		for (const { gap } of engineGaps(json)) {
			const key = gap ?? NO_PLAN;
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
	}
	return (
		sortGapIds([...counts.keys()])
			.map((k) => `${k} ${counts.get(k)}`)
			.join(', ') || 'none'
	);
}

/** Plan IDs in roadmap order (M9 before M15a), then `bug`, `unplanned` and untagged last. */
function sortGapIds(keys: string[]): string[] {
	const rank = (k: string) => (k === NO_PLAN ? 3 : k === 'unplanned' ? 2 : k === 'bug' ? 1 : 0);
	return keys.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true }));
}

/**
 * The engine gap list as Markdown, one section per plan ID (untagged last), each line
 * `character: test name. needs`. `npm run check:rules-coverage -- --gaps` prints it.
 */
export function renderGapList(files: ReadonlyMap<CharacterId, string>): string {
	const byGap = new Map<string, string[]>();
	for (const [id, json] of files) {
		for (const { title, gap, needs } of engineGaps(json)) {
			const key = gap ?? NO_PLAN;
			const lines = byGap.get(key) ?? [];
			lines.push(`- ${id}: ${title}${needs ? `. ${needs}` : ''}`);
			byGap.set(key, lines);
		}
	}
	return sortGapIds([...byGap.keys()])
		.map((k) => `## ${k} (${byGap.get(k)!.length})\n${byGap.get(k)!.join('\n')}`)
		.join('\n\n');
}

// ---------------------------------------------------------------------------------------
// New tests
// ---------------------------------------------------------------------------------------

/** Waits on a person, not the engine: the test still has to be written. */
export const TO_WRITE = 'unplanned: write this test from the wiki page';

/**
 * A test still to write: it waits (so it is expected to fail) and fails until someone replaces
 * its steps with the example's cast, steps and checks.
 */
function toWrite(name: string, source: string, jinx?: CharacterId) {
	return {
		name,
		source,
		...(jinx ? { jinx } : {}),
		waits: TO_WRITE,
		steps: [{ probe: 'script.problems', is: ['write this test'] }]
	};
}

/**
 * A new character's tests file: one test to write per example on its wiki page (or one when
 * the examples are not known). `examples` are short paraphrased titles, never wiki text; an
 * empty string gives a bare "Example N".
 */
export function renderCharacterTests(character: Character, examples?: readonly string[]) {
	const url = `${wikiUrl(character.name)}#Examples`;
	const titles = examples?.length
		? examples.map((gist, i) => `Example ${i + 1}${gist ? `: ${gist}` : ''}`)
		: ['wiki examples'];
	return { tests: titles.map((title) => toWrite(title, url)) };
}

/** A new jinx's test to write, for the tests file of `owner`, the character whose rules hold it. */
export function renderJinxTest(owner: Character, partner: Character) {
	return toWrite(
		`${partner.name} jinx: the rule the jinx imposes`,
		`${wikiUrl(owner.name)}#Related_Jinxes`,
		partner.id
	);
}

// ---------------------------------------------------------------------------------------
// Coverage check
// ---------------------------------------------------------------------------------------

export interface CoverageInput {
	characters: readonly Character[];
	jinxes: readonly Jinx[];
	/** Characters' tests files in ITEM_TESTS_DIR, by character id. */
	itemTests: ReadonlyMap<CharacterId, string>;
}

export interface CoverageReport {
	problems: string[];
	characterFiles: number;
	jinxesTested: number;
	/** Tests written but waiting on the engine, or still to write. */
	characterWaits: number;
	jinxWaits: number;
	/** Characters / jinxes with no test waiting. */
	charactersDone: number;
	jinxesDone: number;
}

/**
 * Every official character has a tests file with a test of its own that cites its wiki page;
 * every jinx has a test naming it (`"jinx"`) in either character's tests file; and no tests
 * file or jinx test is left for a character or jinx that no longer exists.
 */
export function checkCoverage(input: CoverageInput): CoverageReport {
	const problems: string[] = [];
	const report: CoverageReport = {
		problems,
		characterFiles: 0,
		jinxesTested: 0,
		characterWaits: 0,
		jinxWaits: 0,
		charactersDone: 0,
		jinxesDone: 0
	};
	const byId = new Map(input.characters.map((c) => [c.id, c]));
	const at = (id: CharacterId) => `${ITEM_TESTS_DIR}/${id}.tests.json`;

	const files = new Map<CharacterId, ItemTestsSummary>();
	for (const [id, json] of input.itemTests) {
		const file = readItemTests(json);
		if (typeof file === 'string') problems.push(`${at(id)}: ${file}`);
		else files.set(id, file);
		if (!byId.has(id)) problems.push(`${at(id)}: no character with this id in roles.json`);
	}

	for (const character of input.characters) {
		const own = files.get(character.id)?.tests.filter((t) => !t.jinx) ?? [];
		if (own.length === 0) {
			problems.push(
				`${at(character.id)}: missing, or no test of its own (run npm run scaffold:rules-tests)`
			);
			continue;
		}
		report.characterFiles++;
		if (!own.some((t) => t.source && citesPage(t.source, character.name))) {
			problems.push(`${at(character.id)}: no test's source cites ${wikiUrl(character.name)}`);
		}
		const waits = own.filter((t) => t.waits).length;
		report.characterWaits += waits;
		if (waits === 0) report.charactersDone++;
	}

	const jinxTests = new Map<string, ItemTestsSummary['tests']>();
	for (const [id, file] of files) {
		for (const t of file.tests) {
			if (!t.jinx) continue;
			const key = pairKey(id, t.jinx);
			jinxTests.set(key, [...(jinxTests.get(key) ?? []), t]);
		}
	}
	const pairs = new Set(input.jinxes.map((j) => pairKey(...j.characters)));
	for (const { characters } of input.jinxes) {
		const tests = jinxTests.get(pairKey(...characters));
		if (!tests) {
			problems.push(
				`jinx ${characters.join(' + ')}: no test names it ("jinx") in either character's tests file`
			);
			continue;
		}
		report.jinxesTested++;
		const waits = tests.filter((t) => t.waits).length;
		report.jinxWaits += waits;
		if (waits === 0) report.jinxesDone++;
	}
	for (const [id, file] of files) {
		for (const t of file.tests) {
			if (t.jinx && !pairs.has(pairKey(id, t.jinx))) {
				problems.push(
					`${at(id)}: "${t.name}" names a jinx with ${t.jinx}, which jinxes.json does not have`
				);
			}
		}
	}
	return report;
}
