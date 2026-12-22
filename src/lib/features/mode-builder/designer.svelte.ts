import {
	fileKind,
	parseModeOrRule,
	setAt,
	splitIssue,
	type GameFile,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import type { CharacterId, GameData } from '#lib/core/data/index.ts';
import { fileContext, runFileTests, type TestedFile } from '#lib/core/item-tests/file-tests.ts';
import { flowPartOf } from '#lib/core/item-tests/flow-parts.ts';
import {
	parseItemTests,
	type ItemTestsFile,
	type TestScript
} from '#lib/core/item-tests/format.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { modeDraft } from './draft.svelte.ts';
import type { GuideAt } from './guide-at.ts';
import { testTable, type TestTable } from './test-table.ts';

/** A game the app plays, which a file may be written for. */
export interface BaseGame {
	id: string;
	name: string;
	version: number;
	parts: Record<string, unknown>;
}

export const BASE_GAMES: readonly BaseGame[] = ALL_RULESETS.map((r) => ({
	id: r.id,
	name: r.name,
	version: r.version,
	parts: r
}));

/** The Game drop-down's option for a game of one's own. */
export const NEW_GAME = 'new-game';

const objectOf = (v: unknown): Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * What every piece of the Game designer reads and changes: the file on the designer, what the
 * checker makes of it, and the game it is for. The page makes one and hands it to each piece
 * (`designer-pieces.ts`), so a piece added or taken away needs nothing else from the page.
 */
export class Designer {
	/** The official characters' ids, once loaded, for the checker. */
	known = $state.raw<ReadonlySet<CharacterId>>();
	/** Save's own problems, listed before the checker's. */
	saveIssues = $state<string[]>([]);
	/** The official game data, once loaded, which the file's tests play on. */
	data = $state.raw<GameData>();
	/** The tests' results, and the file and tests they ran on. */
	ran = $state.raw<{ on: string; results: TestResult[] }>();
	/** The test in view in the Tests piece, by its place in the tests file. */
	testAt = $state(0);

	readonly draft = $derived(modeDraft.current);
	readonly file = $derived(this.draft.file);
	readonly kind = $derived(fileKind(this.file));
	readonly parsed = $derived(parseModeOrRule(this.file, this.known));
	readonly built = $derived<GameMode | SpecialRule | GameFile | undefined>(
		this.parsed.ok
			? 'mode' in this.parsed
				? this.parsed.mode
				: 'rule' in this.parsed
					? this.parsed.rule
					: this.parsed.game
			: undefined
	);
	readonly issues = $derived(this.parsed.ok ? [] : this.parsed.issues);
	readonly shownIssues = $derived([
		...this.saveIssues,
		...this.issues.filter((i) => !this.saveIssues.includes(i))
	]);
	readonly name = $derived(
		typeof this.file.name === 'string' && this.file.name ? this.file.name : ''
	);

	/** The first game the file names, by id. */
	readonly firstGame = $derived.by(() => {
		const games = this.file.games;
		return Array.isArray(games) ? objectOf(games[0]).id : undefined;
	});
	/** The game the file changes; none for a game of one's own. */
	readonly baseGame = $derived(
		this.kind === 'game' ? undefined : BASE_GAMES.find((g) => g.id === this.firstGame)
	);
	/** The Game drop-down's value. */
	readonly gameChoice = $derived(this.kind === 'game' ? NEW_GAME : this.baseGame?.id);
	/** The game parts the file sets itself. */
	readonly gameParts = $derived(objectOf(this.file.game));
	/** The setup parts the file sets. */
	readonly setupParts = $derived(objectOf(this.file.setup));

	/** The file's tests (M100), as written; none when it has no tests file. */
	readonly testsJson = $derived(this.draft.tests);
	readonly testsParsed = $derived(
		this.testsJson === undefined ? undefined : parseItemTests(this.testsJson)
	);
	readonly tests = $derived<ItemTestsFile | undefined>(this.testsParsed?.file);
	/** The file and its tests as they are, to tell when the results are from before a change. */
	readonly testedText = $derived(JSON.stringify([this.file, this.testsJson]));
	/** The results, when they are from the file and tests as they are now. */
	readonly results = $derived(this.ran?.on === this.testedText ? this.ran.results : undefined);
	/** The test in view, its place kept within the list. */
	readonly openAt = $derived(
		Math.min(this.testAt, Math.max(0, (this.tests?.tests.length ?? 0) - 1))
	);
	/** The flowchart's parts the test in view plays through. */
	readonly testedParts = $derived(
		(this.tests?.tests[this.openAt]?.steps ?? []).flatMap((e) => flowPartOf(e) ?? [])
	);
	/** Where each failing test failed, by the flowchart's part, first failure first. */
	readonly failures = $derived(
		(this.results ?? []).flatMap((result, i) => {
			if (result.outcome !== 'fail') return [];
			const steps = this.tests?.tests[i]?.steps ?? [];
			const parts = result.failures.flatMap((f) => {
				const entry = f.step === undefined ? undefined : steps[f.step];
				return (entry && flowPartOf(entry)) ?? [];
			});
			return [{ test: result.name, parts }];
		})
	);

	constructor(readonly guide: (at: GuideAt) => void) {}

	set(path: readonly (string | number)[], value: unknown) {
		modeDraft.setFile(setAt(this.file, path, value) as Record<string, unknown>);
	}

	/** Writes the file for a game the app plays, or as a game of its own. */
	chooseGame(id: string) {
		let next: Record<string, unknown> = { ...this.file };
		if (id === NEW_GAME) {
			delete next.games;
			next = { ...next, game: next.game ?? {}, version: next.version ?? 1 };
		} else {
			const game = BASE_GAMES.find((g) => g.id === id);
			if (!game) return;
			delete next.version;
			next.games = [{ id: game.id, version: game.version }];
		}
		modeDraft.setFile(next);
	}

	/** One part of the game set, or left to the game (an empty `game` is left out of a mode). */
	setGamePart(part: string, value: unknown) {
		const next = setAt(this.file, ['game', part], value) as Record<string, unknown>;
		const game = next.game as Record<string, unknown> | undefined;
		if (this.kind !== 'game' && game && Object.keys(game).length === 0) delete next.game;
		modeDraft.setFile(next);
	}

	/** The file as its tests see it, with its game's parts when it reads. */
	readonly tested = $derived<TestedFile>({
		name: this.name,
		...(this.baseGame ? { game: this.baseGame.id } : {}),
		...(this.built ? { built: this.built } : {})
	});

	/** Runs every test on the file as it is now: its game, or its game's parts over the script's. */
	runTests() {
		if (!this.tests || !this.data) return;
		this.ran = {
			on: this.testedText,
			results: runFileTests(this.tested, this.tests, this.data)
		};
	}

	/** What the test in view is written with; a script that doesn't load leaves its file's game. */
	readonly table = $derived(this.tableOf(this.tests?.tests[this.openAt]?.script));

	/** What a test on `script` is written with, the tests file's own script when it names none. */
	tableOf(script: TestScript | undefined): TestTable | undefined {
		if (!this.data) return undefined;
		for (const named of [script ?? this.tests?.script, undefined]) {
			try {
				return testTable(fileContext(this.tested, named, this.data).script, this.data);
			} catch {
				// No such script: the tests' results say so.
			}
		}
		return undefined;
	}

	/** Whether a tests file reads; one with no tests left is none at all. */
	testsRead(next: unknown): boolean {
		return next === undefined || parseItemTests(next).file !== undefined;
	}

	/** How many problems are in a part, `setup.<part>` or `game.<part>`. */
	problemsIn(part: string, root: 'setup' | 'game' = 'setup'): number {
		const at = `${root}.${part}`;
		return this.shownIssues.filter((i) => {
			const { path } = splitIssue(i);
			return path === at || path.startsWith(`${at}.`) || path.startsWith(`${at}[`);
		}).length;
	}
}
