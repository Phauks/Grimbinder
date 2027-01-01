import { emptyFile, setAt, splitIssue } from '#lib/core/modes/builder.ts';
import {
	combineRules,
	CONTENT_FIELDS,
	contentCharacter,
	fileKind,
	freeId,
	GAME_MODES,
	gameCards,
	heldAlone,
	heldGameNames,
	heldIn,
	isTableFile,
	knownIn,
	parseModeOrRule,
	parseTableGame,
	scriptsWithout,
	STANDARD,
	type AnyGameFile,
	type ContentField,
	type GameMode,
	type SpecialRule,
	type StackedPick
} from '#lib/core/modes/index.ts';
import { idFollows, idFor, waitsForName } from '#lib/core/modes/entry-ids.ts';
import type { TeamHalf } from '#lib/core/modes/team-parts.ts';
import { readGameBackground } from '#lib/core/backgrounds/background-file.ts';
import { readMadeFonts } from '#lib/core/data/fonts.ts';
import { boardGames } from '#lib/features/modes/board-games.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import { draftParts as electionDraft } from '#lib/core/elections/edit.ts';
import type { CharacterId, GameData } from '#lib/core/data/index.ts';
import { currentGameId } from '#lib/core/data/ruleset/moved-games.ts';
import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
import type { GameParts, Ruleset, TypeRule } from '#lib/core/data/ruleset/types.ts';
import type { Json } from '#lib/core/data/validate.ts';
import { fileContext, runFileTests, type TestedFile } from '#lib/core/item-tests/file-tests.ts';
import { flowPartOf } from '#lib/core/item-tests/flow-parts.ts';
import {
	BOARD_KIT,
	parseItemTests,
	type AnyItemTest,
	type ItemTestsFile,
	type TestScript
} from '#lib/core/item-tests/format.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { draftParts as nightDraft } from '#lib/core/one-night/edit.ts';
import { ANSWERER } from '#lib/core/item-tests/ask-games.ts';
import { GUESSER } from '#lib/core/item-tests/bluff-games.ts';
import { PLAYER } from '#lib/core/item-tests/quick-games.ts';
import { askDraft } from '#lib/core/word-games/ask-edit.ts';
import { roomsDraft } from '#lib/core/two-rooms/edit.ts';
import { bluffDraft } from '#lib/core/word-games/bluff-edit.ts';
import { placeDraft } from '#lib/core/word-games/place-edit.ts';
import { isRoundKind, roundGame } from './rounds/round-games.ts';
import { MASTER } from '#lib/core/word-games/clues.ts';
import { draftParts as wordDraft, withWinLines } from '#lib/core/word-games/edit.ts';
import { cardsOf } from '#lib/core/elections/rules.ts';
import { savedFiles } from './saved-files.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { modeDraft } from './draft.svelte.ts';
import { roleChoices, type TeamsAndRoles } from './table/table-fields.ts';
import { TABLE_KINDS, type TableKind } from './table/table-kinds.ts';
import { kindOfStart, startIds, startingParts } from './table/table-starts.ts';
import { NO_CHARACTERS, testTable, type TestTable } from './test-table.ts';

/** A game this device has, which a file may be written for. */
export interface BaseGame {
	id: string;
	name: string;
	version: number;
	parts: Record<string, unknown>;
}

export const baseGames = (): BaseGame[] =>
	boardGames().map((r) => ({ id: r.id, name: r.name, version: r.version, parts: { ...r } }));

/** The Game drop-down's option for a game of one's own. */
export const NEW_GAME = 'new-game';

/** Played on the board, day and night (`Designer.playedAs`). */
export const BOARD = 'board';

/** The fields that say how a game is played, which another way of playing it has its own of. */
const PLAY_FIELDS = ['game', 'setup', 'rules', 'unconfirmed', ...CONTENT_FIELDS];

/** The id the game being designed goes by while it is on the designer. */
const OWN_RULESET = 'designed-game';

/** A mode or rule a game of one's own holds, as the designer lists it. */
export interface HeldPick {
	/** Its place in the game's file. */
	at: number;
	id: string;
	name: string;
	about: string;
	kind: 'game-mode' | 'special-rule';
	problems: number;
	/** The file as the app plays it, once it reads. */
	pick?: StackedPick;
}

type ReadFile = ReturnType<typeof parseModeOrRule> | ReturnType<typeof parseTableGame>;
const fileOf = (parsed: ReadFile): GameMode | SpecialRule | AnyGameFile | undefined =>
	parsed.ok
		? 'mode' in parsed
			? parsed.mode
			: 'rule' in parsed
				? parsed.rule
				: parsed.game
		: undefined;

const textOf = (v: unknown): string => (typeof v === 'string' ? v : '');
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
	/** Which screen of a round is being changed, in a game played a round at a time. */
	screen = $state<string>();
	/** Which choice of rounds is being changed, in a game that has several. */
	plan = $state(0);
	/** The app's game each way of playing was last started from, which choosing it goes back to. */
	private lastStart = $state.raw<Partial<Record<TableKind['id'], string>>>({});

	/** The number of players the deal is shown at, a usual table's until one is picked. */
	players = $state<number>();

	/** The halves of the sides added to a mode and not changed yet (`steps/steps.ts`). */
	openHalves = $state.raw<readonly TeamHalf[]>([]);

	/** The ids of a game's modes and rules being tried in How it plays, in the order tried. */
	triedIds = $state.raw<readonly string[]>([]);

	readonly draft = $derived(modeDraft.current);
	/** The file on the designer, which Save keeps: a game, mode or rule. */
	readonly whole = $derived(this.draft.file);
	private readonly wholeKind = $derived(fileKind(this.whole));
	/** The kind of game the app runs that it is; none for one on the board, a mode or a rule. */
	readonly tableKind = $derived(
		this.wholeKind === 'game' ? TABLE_KINDS.find((kind) => kind.is(this.whole)) : undefined
	);
	private readonly wholeParsed = $derived<ReadFile>(
		this.wholeKind === 'game' && isTableFile(this.whole)
			? parseTableGame(this.whole)
			: parseModeOrRule(this.whole, this.known)
	);
	readonly wholeBuilt = $derived(fileOf(this.wholeParsed));
	readonly wholeName = $derived(textOf(this.whole.name));

	/** A game of one's own as its modes and rules see it: the game they are written for. */
	private readonly ownGame = $derived<BaseGame>({
		id: textOf(this.whole.id),
		name: this.wholeName,
		version: typeof this.whole.version === 'number' ? this.whole.version : 1,
		parts: objectOf(this.whole.game)
	});
	private readonly heldFiles = $derived(
		this.wholeKind === 'game' && !this.tableKind && Array.isArray(this.whole.modesAndRules)
			? this.whole.modesAndRules.map(objectOf)
			: []
	);
	/** The mode or rule of the game that is open, by its place; none while the game itself is. */
	readonly inside = $derived(
		this.draft.inside !== undefined && this.heldFiles[this.draft.inside]
			? this.draft.inside
			: undefined
	);
	/** The game holding the mode or rule that is open. */
	readonly holder = $derived(this.inside === undefined ? undefined : this.ownGame);

	/** The game's modes and rules. */
	readonly held = $derived<HeldPick[]>(
		this.heldFiles.map((file, at) => {
			const parsed = this.readHeld(file);
			const built = fileOf(parsed);
			return {
				at,
				id: textOf(file.id),
				name: textOf(file.name),
				about: textOf(file.about),
				kind:
					fileKind(heldAlone(file, this.ownGame)) === 'special-rule' ? 'special-rule' : 'game-mode',
				problems: parsed.ok ? 0 : parsed.issues.length,
				...(built && built.kind !== 'game' ? { pick: built } : {})
			};
		})
	);
	/** Those being tried together, and what the game plays as with them. */
	readonly tried = $derived(
		this.triedIds.flatMap((id) => this.held.find((h) => h.id === id)?.pick ?? [])
	);
	readonly triedTogether = $derived(combineRules(STANDARD, this.tried));

	/** What is open: the file itself, or a mode or rule of the game as a file of its own. */
	readonly file = $derived(
		this.inside === undefined ? this.whole : heldAlone(this.heldFiles[this.inside], this.ownGame)
	);
	readonly kind = $derived(fileKind(this.file));
	readonly parsed = $derived(
		this.inside === undefined ? this.wholeParsed : this.readHeld(this.heldFiles[this.inside])
	);
	readonly built = $derived(fileOf(this.parsed));
	readonly issues = $derived(this.parsed.ok ? [] : this.parsed.issues);
	/** The game's problems outside the mode or rule that is open. */
	readonly issuesElsewhere = $derived(
		this.inside === undefined || this.wholeParsed.ok
			? 0
			: this.wholeParsed.issues.filter((i) => !i.startsWith(`modesAndRules[${this.inside}]`)).length
	);
	readonly name = $derived(textOf(this.file.name));
	/** A file nobody has written in yet, which has done nothing wrong. */
	private readonly blank = $derived(JSON.stringify(this.file) === JSON.stringify(emptyFile()));
	/** Ids come from names, so something with neither is only missing its name. */
	readonly shownIssues = $derived([
		...this.saveIssues,
		...(this.blank ? [] : this.issues).filter(
			(i) => !this.saveIssues.includes(i) && !waitsForName(this.file, splitIssue(i).path)
		)
	]);

	/** The first game the file names, by its id today. */
	readonly firstGame = $derived.by(() => {
		const games = this.file.games;
		const id = Array.isArray(games) ? objectOf(games[0]).id : undefined;
		return typeof id === 'string' ? currentGameId(id) : undefined;
	});
	/** The game the file changes; none for a game of one's own. */
	readonly baseGame = $derived(
		this.holder ??
			(this.kind === 'game' ? undefined : baseGames().find((g) => g.id === this.firstGame))
	);
	/** The Game drop-down's value. */
	readonly gameChoice = $derived(this.kind === 'game' ? NEW_GAME : this.baseGame?.id);
	/** The game parts the file sets itself. */
	readonly gameParts = $derived(objectOf(this.file.game));
	/** A game of elections' parts as far as they are written, the rest blank. */
	readonly electionParts = $derived<ElectionParts>(electionDraft(this.gameParts));
	/** A one night game's, the same way. */
	readonly nightParts = $derived<NightParts>(nightDraft(this.gameParts));
	/** A secret word game's, the same way. */
	readonly wordParts = $derived<WordParts>(wordDraft(this.gameParts));
	/** A game played a round at a time, the same way; none for any other. */
	readonly round = $derived.by(() => {
		const id = this.tableKind?.id;
		return isRoundKind(id)
			? roundGame(id, this.gameParts, { plan: this.plan, chosen: this.players })
			: undefined;
	});
	/**
	 * How the game is played: `board`, or the id of the app's own game whose rounds are shaped
	 * like its own (cards on tracks or quests, a night of cards or of dice).
	 */
	readonly playedAs = $derived(this.tableKind?.like(this.gameParts) ?? BOARD);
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
	/** The fonts the game shows in. */
	readonly fonts = $derived(readMadeFonts(this.file.fonts) ?? {});
	/** The background its board shows, while it reads. */
	readonly background = $derived.by(() => {
		const read = readGameBackground(this.file.background);
		return read.ok ? read.background : undefined;
	});
	/** The game's characters as the app shows them. */
	readonly cast = $derived(this.characters.map(contentCharacter));
	/** The game's character types, once the file has them; none in a mode or rule. */
	private readonly partsText = $derived(
		this.wholeKind === 'game' ? JSON.stringify(objectOf(this.whole.game)) : undefined
	);
	/** The game of its own as a ruleset, for its words and types, while it has its main parts. */
	readonly ownRuleset = $derived.by((): Ruleset | undefined => {
		if (this.partsText === undefined) return undefined;
		const parts = partsAsPlayed(JSON.parse(this.partsText) as Record<string, unknown>, undefined);
		if (!parts.terms || !parts.types || !parts.alignments) return undefined;
		return {
			id: OWN_RULESET,
			name: this.wholeName,
			version: 1,
			source: '',
			categories: [],
			...(parts as GameParts)
		};
	});
	readonly types = $derived<readonly TypeRule[]>(this.ownRuleset?.types ?? []);

	/** The file's tests (M100), as written; none when it has no tests file, or for a mode in a game. */
	readonly testsJson = $derived(this.inside === undefined ? this.draft.tests : undefined);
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

	/** `guide` opens the file guide at a section. */
	constructor(private readonly guide: (section: string) => void) {}

	/** Opens the file guide, at a game the app runs' own section. */
	openGuide() {
		this.guide(this.tableKind?.id ?? 'overview');
	}

	/** Checks a mode or rule the game holds, against the game as it is now. */
	private readHeld(file: Record<string, unknown>): ReadFile {
		const { id, name, parts } = this.ownGame;
		return parseModeOrRule(
			heldAlone(file, this.ownGame),
			knownIn(this.whole, this.known),
			heldGameNames(id, { name, parts: parts as Partial<GameParts> })
		);
	}

	/** Keeps what is open: the file itself, or a mode or rule in its place in the game. */
	private write(next: Record<string, unknown>) {
		modeDraft.setFile(
			this.inside === undefined
				? next
				: (setAt(this.whole, ['modesAndRules', this.inside], heldIn(next)) as Record<
						string,
						unknown
					>)
		);
	}

	/** Every id a file on this device, or another of the game's modes and rules, goes by. */
	private otherIds(): string[] {
		if (this.holder) return this.held.flatMap((h) => (h.at === this.inside ? [] : [h.id]));
		return [...savedFiles().map((m) => m.id), ...GAME_MODES.map((m) => m.id)];
	}

	/** Whether the id open is one a saved copy goes by, which links and saved games know. */
	private idSaved(id: string): boolean {
		const saved = savedFiles().find((m) => m.id === this.draft.editing);
		if (!saved || !this.holder) return !!saved && saved.id === id;
		return JSON.stringify(('modesAndRules' in saved && saved.modesAndRules) || []).includes(
			`"${id}"`
		);
	}

	/** Names the file, and its id with it while that comes from the name (`entry-ids.ts`). */
	setName(name: string) {
		const id = textOf(this.file.id);
		// A mode added to a game with no name yet goes by a stand-in.
		const follows = idFollows(id, this.name) || (!this.name && /^mode(-\d+)?$/.test(id));
		const next = setAt(this.file, ['name'], name) as Record<string, unknown>;
		this.write(follows && !this.idSaved(id) ? { ...next, id: idFor(name, this.otherIds()) } : next);
	}

	set(path: readonly (string | number)[], value: unknown) {
		this.write(setAt(this.file, path, value) as Record<string, unknown>);
	}

	/** Opens one of the game's modes or rules, or the game again. */
	open(at: number | undefined) {
		modeDraft.setInside(at);
	}

	/** Adds a mode or rule to the game, under an id none of its others has, and returns its place. */
	addHeld(file: Record<string, unknown>): number {
		const ids = this.held.map((h) => h.id);
		const id = textOf(file.id);
		const added = { ...heldIn(file), id: id && !ids.includes(id) ? id : freeId(id || 'mode', ids) };
		this.setContents('modesAndRules', [...this.heldFiles, added]);
		return this.heldFiles.length - 1;
	}

	removeHeld(at: number) {
		this.setContents(
			'modesAndRules',
			this.heldFiles.filter((_, i) => i !== at)
		);
	}

	/** Tries one of the game's modes or rules in How it plays, or stops trying it. */
	tryHeld(id: string, on: boolean) {
		const others = this.triedIds.filter((x) => x !== id);
		this.triedIds = on ? [...others, id] : others;
	}

	/** The objects in one of the game's lists of contents. */
	private list(field: ContentField): Record<string, unknown>[] {
		const list = this.wholeKind === 'game' ? this.whole[field] : undefined;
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

	/** Changes a one night game, the same way (`core/one-night/edit.ts`). */
	changeNight(change: (game: NightParts) => NightParts) {
		this.set(['game'], change(this.nightParts));
	}

	/**
	 * Changes a secret word game, the same way (`core/word-games/edit.ts`), with something for
	 * the table to read when each side that can win does.
	 */
	changeWord(change: (game: WordParts) => WordParts) {
		const lineOf = (team: string) => t('word-designer.winLine', { team });
		this.set(['game'], withWinLines(change(this.wordParts), lineOf));
	}

	/** Where playing it a way starts: on the board, or as the start it last had. */
	startOf(way: typeof BOARD | TableKind['id']): string {
		if (way === BOARD) return BOARD;
		if (way === this.tableKind?.id) return this.playedAs;
		return this.lastStart[way] ?? startIds(way)[0]!;
	}

	/**
	 * Plays the game on the board, or as one of the starts of a game the app runs. What the file had is put aside, and comes back when it is played that way again.
	 */
	playAs(way: string) {
		if (way === this.playedAs) return;
		if (this.tableKind) this.lastStart = { ...this.lastStart, [this.tableKind.id]: this.playedAs };
		const own = Object.entries(this.whole);
		modeDraft.park(this.playedAs, {
			parts: Object.fromEntries(own.filter(([key]) => PLAY_FIELDS.includes(key))),
			tests: this.testsJson
		});
		const back = modeDraft.parked(way);
		// Another way of playing has steps of its own, so its tests go with it.
		modeDraft.setTests(back?.tests);
		modeDraft.setFile({
			...Object.fromEntries(own.filter(([key]) => !PLAY_FIELDS.includes(key))),
			...(back?.parts ??
				(kindOfStart(way) ? { game: startingParts(way) } : { game: {}, setup: {} }))
		});
	}

	/** Writes the file for a game the app plays, or as a game of its own. */
	chooseGame(id: string) {
		// A mode or rule in a game is for that game alone.
		if (this.holder) return;
		// A game the app runs changes no other game: its parts stay behind.
		if (id !== NEW_GAME) this.playAs(BOARD);
		let next: Record<string, unknown> = { ...this.file };
		if (id === NEW_GAME) {
			delete next.games;
			next = { ...next, game: next.game ?? {}, version: next.version ?? 1 };
		} else {
			const game = baseGames().find((g) => g.id === id);
			if (!game) return;
			delete next.version;
			delete next.fitsFrom;
			if (Object.keys(objectOf(next.game)).length === 0) delete next.game;
			// Only a game of its own holds characters, scripts and cards.
			for (const field of CONTENT_FIELDS) delete next[field];
			next.games = [{ id: game.id, version: game.version }];
		}
		this.write(next);
	}

	/** One part of the game set, or left to the game (an empty `game` is left out of a mode). */
	setGamePart(part: string, value: unknown) {
		const next = setAt(this.file, ['game', part], value) as Record<string, unknown>;
		const game = next.game as Record<string, unknown> | undefined;
		if (this.kind !== 'game' && game && Object.keys(game).length === 0) delete next.game;
		this.write(next);
	}

	/** The file as its tests see it, with its game's parts when it reads. */
	readonly tested = $derived<TestedFile>({
		name: this.name,
		...(this.baseGame ? { game: this.baseGame.id } : {}),
		...(this.built && !isTableFile(this.built) ? { built: this.built } : {})
	});

	/** The flowchart's parts a test plays through, or the one its entry at `step` is in. */
	private partsOf(test: AnyItemTest | undefined, step?: number): string[] {
		const steps = test?.steps ?? [];
		const asked = step === undefined ? steps : steps.slice(step, step + 1);
		return asked.flatMap((e) => (this.tableKind?.partOf ?? flowPartOf)(e) ?? []);
	}

	/** Every test on the file as it is now; nothing while they can't run. */
	private readonly runner = $derived.by((): (() => TestResult[]) | undefined => {
		const { built, data, testsJson } = this;
		if (testsJson === undefined) return undefined;
		if (this.tableKind) {
			// It is played only by a file that reads: there is none to lay it over.
			return built && isTableFile(built) ? this.tableKind.runner(built, testsJson) : undefined;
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
		const kind = this.tableKind;
		if (kind) {
			const { game, roles = game.types, cards, ...rounds } = this.testParts(kind);
			return {
				forms: kind.formsOf(this.gameParts),
				ruleset: {
					id: OWN_RULESET,
					name: this.name,
					alignments: game.alignments,
					types: game.types
				},
				...rounds,
				roles: { alignments: game.alignments, types: roles },
				cards,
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

	/**
	 * What a test of a game the app runs names: its parts, the cards by id, and the roles a
	 * player of the test can have, where they aren't the game's own.
	 */
	private testParts({ id }: TableKind): Pick<
		TestTable,
		'cards' | 'election' | 'night' | 'word' | 'round'
	> & {
		game: TeamsAndRoles;
		roles?: TeamsAndRoles['types'];
	} {
		switch (id) {
			case 'election': {
				const game = this.electionParts;
				const cards = cardsOf(game).map((c) => ({ value: c.id, label: c.name }));
				return { game, election: game, cards };
			}
			case 'one-night': {
				// Its cards are its roles.
				const game = this.nightParts;
				return { game, night: game, cards: roleChoices(game) };
			}
			case 'word': {
				const game = this.wordParts;
				const one = game.word.master?.one;
				// The player who writes the word is at the table too.
				const roles = one ? [...game.types, { id: MASTER, one, many: one }] : game.types;
				return { game, word: game, roles };
			}
			case 'ask': {
				const game = askDraft(this.gameParts);
				const { one, hasRole } = game.questions.answerer;
				// The one who answers is at the table too, and may have no role.
				const roles = hasRole ? game.types : [...game.types, { id: ANSWERER, one, many: one }];
				return { game, round: id, roles };
			}
			case 'place':
				return { game: placeDraft(this.gameParts), round: id };
			case 'trick':
			case 'quick': {
				// Everyone at its table is the same.
				const one = t('modes.tests.player');
				const roles = [{ id: PLAYER, one, many: one }];
				return { game: { alignments: [], types: [] }, round: id, roles };
			}
			case 'bluff': {
				const { types, answers } = bluffDraft(this.gameParts);
				const { one } = answers.guesser;
				const roles = [...types, { id: GUESSER, one, many: one }];
				return { game: { alignments: [], types }, round: id, roles };
			}
			case 'rooms':
				return { game: roomsDraft(this.gameParts), round: id };
		}
	}

	/** Whether a tests file reads; one with no tests left is none at all. */
	testsRead(next: unknown): boolean {
		return next === undefined || this.readTests(next).file !== undefined;
	}
	private readTests(json: unknown) {
		return parseItemTests<string, string>(json, this.tableKind?.kit ?? BOARD_KIT);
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
