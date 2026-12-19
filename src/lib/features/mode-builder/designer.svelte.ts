import {
	fileKind,
	gameFileRuleset,
	parseModeOrRule,
	setAt,
	splitIssue,
	type GameFile,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { ALL_RULESETS, rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterId, GameData, Script } from '#lib/core/data/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { playingGame, testsContext } from '#lib/core/item-tests/context.ts';
import { flowPartOf } from '#lib/core/item-tests/flow-parts.ts';
import { characterLookup, type CharacterLookup } from '#lib/core/model/characters.ts';
import {
	parseItemTests,
	type ItemTestsFile,
	type TestScript
} from '#lib/core/item-tests/format.ts';
import { runTestsFile, type ItemTestContext, type TestResult } from '#lib/core/item-tests/run.ts';
import { modeDraft } from './draft.svelte.ts';
import type { GuideAt } from './guide-at.ts';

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

	/** Runs every test on the file as it is now: its game, or its game's parts over the script's. */
	runTests() {
		const tests = this.tests;
		if (!tests || !this.data) return;
		// One context for each script the tests name, for this run only.
		const contexts: Record<string, ItemTestContext> = {};
		const contextOf = (script: TestScript | undefined) =>
			(contexts[JSON.stringify(script ?? null)] ??= this.contextOf(script));
		this.ran = { on: this.testedText, results: runTestsFile(tests, contextOf) };
	}

	/** The characters the test in view plays with, for its players' names. */
	readonly openCharacters = $derived.by((): CharacterLookup | undefined => {
		const test = this.tests?.tests[this.openAt];
		if (!test || !this.data) return undefined;
		try {
			const { script, data } = this.contextOf(test.script ?? this.tests?.script);
			return characterLookup(data, script);
		} catch {
			return characterLookup(this.data, { meta: { name: '' }, entries: [] });
		}
	});

	/** What a test plays on: the script it names, with the file's game laid over it. */
	private contextOf(script: TestScript | undefined): ItemTestContext {
		const data = this.data;
		if (!data) throw new Error('the game data has not loaded');
		// A test that names no script plays an empty one of the file's game.
		const empty: Script = {
			meta: { name: this.name, ...(this.baseGame ? { ruleset: this.baseGame.id } : {}) },
			entries: []
		};
		const loaded = testsContext(script, data, empty);
		const game = this.testedGame()?.(loaded.script);
		return game ? playingGame(loaded, game) : loaded;
	}

	/** The game a test's script plays with this file: the file's own game, or the parts it changes. */
	private testedGame(): ((script: Script) => Ruleset | undefined) | undefined {
		const built = this.built;
		if (!built) return undefined;
		if (built.kind === 'game') {
			const game = gameFileRuleset(built);
			return () => game;
		}
		const parts = built.kind === 'special-rule' ? undefined : built.game;
		if (!parts || Object.keys(parts).length === 0) return undefined;
		return (script) => ({ ...rulesetOf(script), ...parts });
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
