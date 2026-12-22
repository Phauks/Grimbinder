import { setAt, splitIssue } from '#lib/core/modes/builder.ts';
import {
	CONTENT_FIELDS,
	contentCharacter,
	fileKind,
	gameCards,
	electionFileRules,
	isElectionFile,
	parseElection,
	parseModeOrRule,
	scriptsWithout,
	type AnyGameFile,
	type ContentField,
	type GameMode,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { draftParts, startingParts } from '#lib/core/elections/edit.ts';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import type { CharacterId, GameData } from '#lib/core/data/index.ts';
import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
import type { GameParts, Ruleset, TypeRule } from '#lib/core/data/ruleset/types.ts';
import type { Json } from '#lib/core/data/validate.ts';
import { fileContext, runFileTests, type TestedFile } from '#lib/core/item-tests/file-tests.ts';
import { ELECTION_FORMS, electionPartOf } from '#lib/core/item-tests/election-forms.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import { flowPartOf } from '#lib/core/item-tests/flow-parts.ts';
import {
	BOARD_KIT,
	parseItemTests,
	type AnyItemTest,
	type ItemTestsFile,
	type TestScript
} from '#lib/core/item-tests/format.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { modeDraft } from './draft.svelte.ts';
import type { GuideAt } from './guide-at.ts';
import { NO_CHARACTERS, testTable, type TestTable } from './test-table.ts';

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

/** Played on the board, day and night (`Designer.playedAs`). */
export const BOARD = 'board';

/** The fields that say how a game is played, which another way of playing it has its own of. */
const PLAY_FIELDS = ['game', 'setup', 'rules', 'unconfirmed', ...CONTENT_FIELDS];

/** The id the game being designed goes by while it is on the designer. */
const OWN_RULESET = 'designed-game';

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
	/** The app's game of elections last started from, which choosing Elections goes back to. */
	lastElection = $state(ELECTION_GAMES[0]!.id);

	readonly draft = $derived(modeDraft.current);
	readonly file = $derived(this.draft.file);
	readonly kind = $derived(fileKind(this.file));
	/** Whether it is a game of elections, which the app runs, rather than one on the board. */
	readonly election = $derived(this.kind === 'game' && isElectionFile(this.file));
	readonly parsed = $derived(
		this.election ? parseElection(this.file) : parseModeOrRule(this.file, this.known)
	);
	readonly built = $derived<GameMode | SpecialRule | AnyGameFile | undefined>(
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
	/** A game of elections' parts as far as they are written, the rest blank. */
	readonly electionParts = $derived<ElectionParts>(draftParts(this.gameParts));
	/**
	 * How the game is played: `board`, or the id of the app's game of elections whose rounds are
	 * shaped like its own (cards on tracks, or quests).
	 */
	readonly playedAs = $derived.by(() => {
		if (!this.election) return BOARD;
		const quests = this.electionParts.election.quests !== undefined;
		return ELECTION_GAMES.find((g) => (g.election.quests !== undefined) === quests)?.id ?? BOARD;
	});
	/** The setup parts the file sets. */
	readonly setupParts = $derived(objectOf(this.file.setup));

	/** What a game of its own holds: its characters' entries, its scripts and its cards. */
	readonly characters = $derived(this.list('characters'));
	readonly scripts = $derived(
		this.list('scripts').map((s) => ({
			id: String(s.id ?? ''),
			name: String(s.name ?? ''),
			...(typeof s.author === 'string' ? { author: s.author } : {}),
			characters: Array.isArray(s.characters) ? (s.characters as CharacterId[]) : []
		}))
	);
	readonly cards = $derived(gameCards(this.file));
	/** The game's characters as the app shows them. */
	readonly cast = $derived(this.characters.map(contentCharacter));
	/** The game's character types, once the file has them; none in a mode or rule. */
	private readonly partsText = $derived(
		this.kind === 'game' ? JSON.stringify(this.gameParts) : undefined
	);
	/** The game of its own as a ruleset, for its words and types, while it has its main parts. */
	readonly ownRuleset = $derived.by((): Ruleset | undefined => {
		if (this.partsText === undefined) return undefined;
		const parts = partsAsPlayed(JSON.parse(this.partsText) as Record<string, unknown>, undefined);
		if (!parts.terms || !parts.types || !parts.alignments) return undefined;
		return {
			id: OWN_RULESET,
			name: this.name,
			version: 1,
			source: '',
			categories: [],
			...(parts as GameParts)
		};
	});
	readonly types = $derived<readonly TypeRule[]>(this.ownRuleset?.types ?? []);

	/** The file's tests (M100), as written; none when it has no tests file. */
	readonly testsJson = $derived(this.draft.tests);
	readonly testsParsed = $derived(
		this.testsJson === undefined ? undefined : this.readTests(this.testsJson)
	);
	readonly tests = $derived<ItemTestsFile<string, string> | undefined>(this.testsParsed?.file);
	/** The file and its tests as they are, to tell when the results are from before a change. */
	readonly testedText = $derived(JSON.stringify([this.file, this.testsJson]));
	/** The results, when they are from the file and tests as they are now. */
	readonly results = $derived(this.ran?.on === this.testedText ? this.ran.results : undefined);
	/** The test in view, its place kept within the list. */
	readonly openAt = $derived(
		Math.min(this.testAt, Math.max(0, (this.tests?.tests.length ?? 0) - 1))
	);
	/** The flowchart's parts the test in view plays through. */
	readonly testedParts = $derived(this.partsOf(this.tests?.tests[this.openAt]));
	/** Where each failing test failed, by the flowchart's part, first failure first. */
	readonly failures = $derived(
		(this.results ?? []).flatMap((result, i) => {
			if (result.outcome !== 'fail') return [];
			const test = this.tests?.tests[i];
			const parts = result.failures.flatMap((f) =>
				f.step === undefined ? [] : this.partsOf(test, f.step)
			);
			return [{ test: result.name, parts }];
		})
	);

	constructor(readonly guide: (at: GuideAt) => void) {}

	set(path: readonly (string | number)[], value: unknown) {
		modeDraft.setFile(setAt(this.file, path, value) as Record<string, unknown>);
	}

	/** The objects in one of the file's lists of contents. */
	private list(field: ContentField): Record<string, unknown>[] {
		const list = this.kind === 'game' ? this.file[field] : undefined;
		return Array.isArray(list) ? list.map(objectOf) : [];
	}

	/** One of the lists of contents, left out of the file when empty. */
	setContents(field: ContentField, list: readonly unknown[]) {
		this.set([field], list.length ? list : undefined);
	}

	/** Adds a character, or changes the one with its id (`was`, when the id changed too). */
	putCharacter(entry: Json, was = entry.id) {
		const at = this.characters.findIndex((c) => c.id === was);
		const others = this.characters.filter((c, i) => i === at || c.id !== entry.id);
		this.setContents(
			'characters',
			at < 0 ? [...others, entry] : others.map((c) => (c.id === was ? entry : c))
		);
		if (was === entry.id) return;
		this.setContents(
			'scripts',
			this.scripts.map((s) => ({
				...s,
				characters: s.characters
					.map((id) => (id === was ? (entry.id as CharacterId) : id))
					.filter((id, i, all) => all.indexOf(id) === i)
			}))
		);
	}

	/** Takes a character out of the game and its scripts. */
	removeCharacter(id: CharacterId) {
		this.setContents(
			'characters',
			this.characters.filter((c) => c.id !== id)
		);
		this.setContents('scripts', scriptsWithout(this.scripts, id));
	}

	/** Changes a game of elections, one part and all that follows from it (`elections/edit.ts`). */
	changeElection(change: (game: ElectionParts) => ElectionParts) {
		this.set(['game'], change(this.electionParts));
	}

	/**
	 * Plays the game on the board, or as one of the app's games of elections, starting from its
	 * parts. What the file had is put aside, and comes back when it is played that way again.
	 */
	playAs(way: string) {
		if (way === this.playedAs) return;
		if (this.election) this.lastElection = this.playedAs;
		const own = Object.entries(this.file);
		modeDraft.park(this.playedAs, {
			parts: Object.fromEntries(own.filter(([key]) => PLAY_FIELDS.includes(key))),
			tests: this.testsJson
		});
		const back = modeDraft.parked(way);
		// Another way of playing has steps of its own, so its tests go with it.
		modeDraft.setTests(back?.tests);
		modeDraft.setFile({
			...Object.fromEntries(own.filter(([key]) => !PLAY_FIELDS.includes(key))),
			...(back?.parts ?? (way === BOARD ? { game: {}, setup: {} } : { game: startingParts(way) }))
		});
	}

	/** Writes the file for a game the app plays, or as a game of its own. */
	chooseGame(id: string) {
		// A game of elections changes no other game: its parts stay behind.
		if (id !== NEW_GAME) this.playAs(BOARD);
		let next: Record<string, unknown> = { ...this.file };
		if (id === NEW_GAME) {
			delete next.games;
			next = { ...next, game: next.game ?? {}, version: next.version ?? 1 };
		} else {
			const game = BASE_GAMES.find((g) => g.id === id);
			if (!game) return;
			delete next.version;
			if (Object.keys(objectOf(next.game)).length === 0) delete next.game;
			// Only a game of its own holds characters, scripts and cards.
			for (const field of CONTENT_FIELDS) delete next[field];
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
		...(this.built && !isElectionFile(this.built) ? { built: this.built } : {})
	});

	/** The flowchart's parts a test plays through, or the one its entry at `step` is in. */
	private partsOf(test: AnyItemTest | undefined, step?: number): string[] {
		const steps = test?.steps ?? [];
		const asked = step === undefined ? steps : steps.slice(step, step + 1);
		return asked.flatMap((e) => (this.election ? electionPartOf(e) : flowPartOf(e)) ?? []);
	}

	/** Every test on the file as it is now; nothing while they can't run. */
	private readonly runner = $derived.by((): (() => TestResult[]) | undefined => {
		const { built, data, testsJson } = this;
		if (testsJson === undefined) return undefined;
		if (this.election) {
			const { file } = parseItemTests(testsJson, ELECTION_KIT);
			// A game of elections is played only by a file that reads: there is none to lay it over.
			if (!file || !built || !isElectionFile(built)) return undefined;
			return () => runElectionTests(electionFileRules(built), file);
		}
		const { file } = parseItemTests(testsJson);
		return file && data && (() => runFileTests(this.tested, file, data));
	});
	readonly canRunTests = $derived(this.runner !== undefined);

	/** Runs every test on the file as it is now: its game, or its game's parts over the script's. */
	runTests() {
		if (this.runner) this.ran = { on: this.testedText, results: this.runner() };
	}

	/** What the test in view is written with; a script that doesn't load leaves its file's game. */
	readonly table = $derived(this.tableOf(this.tests?.tests[this.openAt]?.script));

	/** What a test on `script` is written with, the tests file's own script when it names none. */
	tableOf(script: TestScript | undefined): TestTable | undefined {
		if (this.election) {
			const { alignments, types } = this.electionParts;
			return {
				forms: ELECTION_FORMS,
				ruleset: { id: OWN_RULESET, name: this.name, alignments, types },
				election: this.electionParts,
				characters: NO_CHARACTERS,
				choices: []
			};
		}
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
		return next === undefined || this.readTests(next).file !== undefined;
	}
	private readTests(json: unknown) {
		return parseItemTests<string, string>(json, this.election ? ELECTION_KIT : BOARD_KIT);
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
