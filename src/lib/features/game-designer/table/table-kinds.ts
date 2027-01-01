/**
 * The kinds of game the app runs itself, as the Game designer makes them: which of its starts
 * (`table-starts.ts`) a game is shaped like, what a file of each holds, and how its tests are written and run. A new kind is an
 * entry here and a piece for its settings (`designer-pieces.ts`).
 */
import type { TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';
import { rowAt, type DealSetup } from '#lib/core/data/ruleset/deal-counts.ts';
import * as elections from '#lib/core/elections/edit.ts';
import {
	CARD_FORMS,
	DICE_FORMS,
	nightForms,
	nightPartOf
} from '#lib/core/item-tests/night-forms.ts';
import { ASK_FORMS, askPartOf } from '#lib/core/item-tests/ask-forms.ts';
import { ASK_KIT, runAskTests } from '#lib/core/item-tests/ask-games.ts';
import { BLUFF_FORMS, bluffPartOf } from '#lib/core/item-tests/bluff-forms.ts';
import { BLUFF_KIT, runBluffTests } from '#lib/core/item-tests/bluff-games.ts';
import { ELECTION_FORMS, electionPartOf } from '#lib/core/item-tests/election-forms.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import type { FormKit, RawEntry } from '#lib/core/item-tests/entry-forms.ts';
import { parseItemTests, type AnyKit, type Check, type Step } from '#lib/core/item-tests/format.ts';
import { NIGHT_KIT, runNightTests } from '#lib/core/item-tests/one-night.ts';
import { PLACE_FORMS, placePartOf } from '#lib/core/item-tests/place-forms.ts';
import { PLACE_KIT, runPlaceTests } from '#lib/core/item-tests/place-games.ts';
import { QUICK_FORMS, quickPartOf } from '#lib/core/item-tests/quick-forms.ts';
import { QUICK_KIT, runQuickTests } from '#lib/core/item-tests/quick-games.ts';
import { ROOMS_FORMS, roomsPartOf } from '#lib/core/item-tests/rooms-forms.ts';
import { ROOMS_KIT, runRoomsTests } from '#lib/core/item-tests/rooms-games.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { runWordTests, WORD_KIT } from '#lib/core/item-tests/word-games.ts';
import { WORD_FORMS, wordPartOf } from '#lib/core/item-tests/word-forms.ts';
import {
	ASK_GUIDE,
	BLUFF_GUIDE,
	ELECTION_GUIDE,
	NIGHT_GUIDE,
	PLACE_GUIDE,
	QUICK_GUIDE,
	ROOMS_GUIDE,
	TRICK_GUIDE,
	WORD_GUIDE
} from '#lib/core/modes/format-guide.ts';
import type { GuideObject } from '#lib/core/modes/guide-objects.ts';
import {
	isAskFile,
	isBluffFile,
	isElectionFile,
	isNightFile,
	isPlaceFile,
	isQuickFile,
	isRoomsFile,
	isTrickFile,
	isWordFile,
	tableFileRules,
	type AnyGameFile
} from '#lib/core/modes/index.ts';
import * as nights from '#lib/core/one-night/edit.ts';
import { roomsDraft } from '#lib/core/two-rooms/edit.ts';
import { askDraft } from '#lib/core/word-games/ask-edit.ts';
import { dealtOf } from '#lib/core/word-games/ask-rules.ts';
import { bluffDraft } from '#lib/core/word-games/bluff-edit.ts';
import { usualTurns } from '#lib/core/word-games/bluff-rules.ts';
import { placeDraft } from '#lib/core/word-games/place-edit.ts';
import { TRICK_FORMS, trickPartOf } from '#lib/core/item-tests/trick-forms.ts';
import { runTrickTests, TRICK_KIT } from '#lib/core/item-tests/trick-games.ts';
import { trickDraft } from '#lib/core/trick-games/edit.ts';
import { quickDraft } from '#lib/core/word-games/quick-edit.ts';
import * as words from '#lib/core/word-games/edit.ts';
import { oddRoles } from '#lib/core/word-games/rules.ts';
import type { TableStartId } from './table-starts.ts';

export interface TableKind {
	/** The format guide's section on it too (`table-guides.ts`). */
	id: TableKindId;
	is(file: object): boolean;
	/** The start whose rounds are shaped like this game's. */
	like(game: unknown): TableStartId;
	guide: readonly GuideObject[];
	kit: AnyKit;
	/** The steps and checks a test of this game is written with. */
	formsOf(game: unknown): FormKit;
	/** The first check of a new test: something true of the game's deal. */
	firstCheck(game: unknown): RawEntry;
	/** The flowchart's part a step or check is in. */
	partOf(entry: Step<string> | Check<string>): string | undefined;
	/** What runs a tests file on the game; nothing for a file that doesn't read. */
	runner(built: AnyGameFile, tests: unknown): (() => TestResult[]) | undefined;
}

const ELECTION: TableKind = {
	id: 'election',
	is: isElectionFile,
	like(game) {
		return elections.draftParts(game).election.quests ? 'quests' : 'tracks';
	},
	guide: ELECTION_GUIDE,
	kit: ELECTION_KIT,
	formsOf: () => ELECTION_FORMS,
	firstCheck(game) {
		const { setup, types } = elections.draftParts(game);
		return dealsCheck(ELECTION_FORMS, setup, types[0]?.id);
	},
	partOf: electionPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, ELECTION_KIT);
		if (!file || !isElectionFile(built)) return undefined;
		return () => runElectionTests(tableFileRules(built), file);
	}
};

const ONE_NIGHT: TableKind = {
	id: 'one-night',
	is: isNightFile,
	like(game) {
		return nights.draftParts(game).night.dice ? 'dice' : 'cards';
	},
	guide: NIGHT_GUIDE,
	kit: NIGHT_KIT,
	formsOf: (game) => nightForms(nights.draftParts(game)),
	firstCheck(game) {
		const parts = nights.draftParts(game);
		const { setup, types } = parts;
		if (setup.counts) return dealsCheck(DICE_FORMS, setup, types[0]?.id);
		const counts = nights.handFor(parts, setup.min);
		return CARD_FORMS.checks.canDeal!.write({ players: setup.min, counts });
	},
	partOf: nightPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, NIGHT_KIT);
		if (!file || !isNightFile(built)) return undefined;
		return () => runNightTests(tableFileRules(built), file);
	}
};

const SECRET_WORD: TableKind = {
	id: 'word',
	is: isWordFile,
	like(game) {
		const { clues, vote } = words.draftParts(game);
		if (vote.until === 'won') return 'won';
		return clues.by === 'draw' ? 'draw' : 'once';
	},
	guide: WORD_GUIDE,
	kit: WORD_KIT,
	formsOf: () => WORD_FORMS,
	firstCheck(game) {
		const parts = words.draftParts(game);
		const players = parts.setup.min;
		const others = oddRoles(parts).reduce((sum, r) => sum + (r.count?.first ?? 1), 0);
		const type = parts.types.find((role) => role.rest)?.id ?? '';
		return WORD_FORMS.checks.deals!.write({ players, type, count: players - others });
	},
	partOf: wordPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, WORD_KIT);
		if (!file || !isWordFile(built)) return undefined;
		return () => runWordTests(tableFileRules(built), file);
	}
};

const QUESTIONS: TableKind = {
	id: 'ask',
	is: isAskFile,
	like(game) {
		return askDraft(game).questions.answers ? 'counted' : 'search';
	},
	guide: ASK_GUIDE,
	kit: ASK_KIT,
	formsOf: () => ASK_FORMS,
	firstCheck(game) {
		const parts = askDraft(game);
		const players = parts.setup.min;
		const [type = '', count = 0] = dealtOf(parts, players)[0] ?? [];
		return ASK_FORMS.checks.deals!.write({ players, type, count });
	},
	partOf: askPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, ASK_KIT);
		if (!file || !isAskFile(built)) return undefined;
		return () => runAskTests(tableFileRules(built), file);
	}
};

const PLACES: TableKind = {
	id: 'place',
	is: isPlaceFile,
	like: () => 'places',
	guide: PLACE_GUIDE,
	kit: PLACE_KIT,
	formsOf: () => PLACE_FORMS,
	firstCheck: (game) =>
		PLACE_FORMS.checks.canPlay!.write({ players: placeDraft(game).setup.min, can: true }),
	partOf: placePartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, PLACE_KIT);
		if (!file || !isPlaceFile(built)) return undefined;
		return () => runPlaceTests(tableFileRules(built), file);
	}
};

const QUICK: TableKind = {
	id: 'quick',
	is: isQuickFile,
	like: () => 'quick',
	guide: QUICK_GUIDE,
	kit: QUICK_KIT,
	formsOf: () => QUICK_FORMS,
	firstCheck: (game) =>
		QUICK_FORMS.checks.canPlay!.write({ players: quickDraft(game).setup.min, can: true }),
	partOf: quickPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, QUICK_KIT);
		if (!file || !isQuickFile(built)) return undefined;
		return () => runQuickTests(tableFileRules(built), file);
	}
};

const MADE_UP: TableKind = {
	id: 'bluff',
	is: isBluffFile,
	like: () => 'bluff',
	guide: BLUFF_GUIDE,
	kit: BLUFF_KIT,
	formsOf: () => BLUFF_FORMS,
	firstCheck(game) {
		const parts = bluffDraft(game);
		const players = parts.setup.min;
		return BLUFF_FORMS.checks.usualTurns!.write({ players, count: usualTurns(parts, players) });
	},
	partOf: bluffPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, BLUFF_KIT);
		if (!file || !isBluffFile(built)) return undefined;
		return () => runBluffTests(tableFileRules(built), file);
	}
};

const TRICKS: TableKind = {
	id: 'trick',
	is: isTrickFile,
	like: () => 'trick',
	guide: TRICK_GUIDE,
	kit: TRICK_KIT,
	formsOf: () => TRICK_FORMS,
	firstCheck: (game) =>
		TRICK_FORMS.checks.canPlay!.write({ players: trickDraft(game).setup.min, can: true }),
	partOf: trickPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, TRICK_KIT);
		if (!file || !isTrickFile(built)) return undefined;
		return () => runTrickTests(tableFileRules(built), file);
	}
};

const TWO_ROOMS: TableKind = {
	id: 'rooms',
	is: isRoomsFile,
	like: () => 'rooms',
	guide: ROOMS_GUIDE,
	kit: ROOMS_KIT,
	formsOf: () => ROOMS_FORMS,
	firstCheck: (game) =>
		ROOMS_FORMS.checks.canPlay!.write({ players: roomsDraft(game).setup.min, can: true }),
	partOf: roomsPartOf,
	runner(built, tests) {
		const { file } = parseItemTests(tests, ROOMS_KIT);
		if (!file || !isRoomsFile(built)) return undefined;
		return () => runRoomsTests(tableFileRules(built), file);
	}
};

export const TABLE_KINDS: readonly TableKind[] = [
	ELECTION,
	ONE_NIGHT,
	SECRET_WORD,
	QUESTIONS,
	PLACES,
	QUICK,
	MADE_UP,
	TRICKS,
	TWO_ROOMS
];

/** How many of its first role the smallest table is dealt. */
function dealsCheck(forms: FormKit, setup: DealSetup, type = ''): RawEntry {
	const count = rowAt(setup, setup.min)?.[type] ?? 0;
	return forms.checks.deals!.write({ players: setup.min, type, count });
}
