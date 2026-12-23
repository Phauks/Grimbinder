/**
 * The kinds of game the app runs itself, as the Game designer makes them: the app's own games to
 * start from, what a file of each holds, and how its tests are written and run. A new kind is an
 * entry here and a piece for its settings (`designer-pieces.ts`).
 */
import * as elections from '#lib/core/elections/edit.ts';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import {
	CARD_FORMS,
	DICE_FORMS,
	nightForms,
	nightPartOf
} from '#lib/core/item-tests/night-forms.ts';
import { ELECTION_FORMS, electionPartOf } from '#lib/core/item-tests/election-forms.ts';
import { ELECTION_KIT, runElectionTests } from '#lib/core/item-tests/elections.ts';
import type { FormKit, RawEntry } from '#lib/core/item-tests/entry-forms.ts';
import { parseItemTests, type AnyKit, type Check, type Step } from '#lib/core/item-tests/format.ts';
import { NIGHT_KIT, runNightTests } from '#lib/core/item-tests/one-night.ts';
import type { TestResult } from '#lib/core/item-tests/run.ts';
import { runWordTests, WORD_KIT } from '#lib/core/item-tests/word-games.ts';
import { WORD_FORMS, wordPartOf } from '#lib/core/item-tests/word-forms.ts';
import { ELECTION_GUIDE, NIGHT_GUIDE, WORD_GUIDE } from '#lib/core/modes/format-guide.ts';
import type { GuideObject } from '#lib/core/modes/guide-objects.ts';
import {
	isElectionFile,
	isNightFile,
	isWordFile,
	tableFileRules,
	type AnyGameFile
} from '#lib/core/modes/index.ts';
import * as nights from '#lib/core/one-night/edit.ts';
import { NIGHT_GAMES } from '#lib/core/one-night/rules.ts';
import * as words from '#lib/core/word-games/edit.ts';
import { oddRoles, WORD_GAMES } from '#lib/core/word-games/rules.ts';

export interface TableKind {
	/** The format guide's section on it too (`table-guides.ts`). */
	id: 'election' | 'one-night' | 'word';
	/** The app's own games of it. */
	games: readonly { readonly id: string; readonly name: string }[];
	is(file: object): boolean;
	/** The one of `games` whose rounds are shaped like this game's. */
	like(game: unknown): string;
	startingParts(id: string): object;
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
	games: ELECTION_GAMES,
	is: isElectionFile,
	like(game) {
		const quests = elections.draftParts(game).election.quests !== undefined;
		return ELECTION_GAMES.find((g) => (g.election.quests !== undefined) === quests)!.id;
	},
	startingParts: elections.startingParts,
	guide: ELECTION_GUIDE,
	kit: ELECTION_KIT,
	formsOf: () => ELECTION_FORMS,
	firstCheck(game) {
		const { setup, types } = elections.draftParts(game);
		return dealsCheck(ELECTION_FORMS, setup.min, types[0]?.id, setup.counts);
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
	games: NIGHT_GAMES,
	is: isNightFile,
	like(game) {
		const dice = nights.draftParts(game).night.dice !== undefined;
		return NIGHT_GAMES.find((g) => (g.night.dice !== undefined) === dice)!.id;
	},
	startingParts: nights.startingParts,
	guide: NIGHT_GUIDE,
	kit: NIGHT_KIT,
	formsOf: (game) => nightForms(nights.draftParts(game)),
	firstCheck(game) {
		const parts = nights.draftParts(game);
		const { setup, types } = parts;
		if (setup.kind === 'table')
			return dealsCheck(DICE_FORMS, setup.min, types[0]?.id, setup.counts);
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
	games: WORD_GAMES,
	is: isWordFile,
	like(game) {
		const { clues, vote } = words.draftParts(game);
		const same = WORD_GAMES.filter((g) => g.vote.until === vote.until);
		return (same.find((g) => g.clues.by === clues.by) ?? same[0]!).id;
	},
	startingParts: words.startingParts,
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

export const TABLE_KINDS: readonly TableKind[] = [ELECTION, ONE_NIGHT, SECRET_WORD];

/** How many of its first role the smallest table is dealt. */
function dealsCheck(
	forms: FormKit,
	players: number,
	type = '',
	counts: Readonly<Record<string, Readonly<Record<string, number>>>>
): RawEntry {
	return forms.checks.deals!.write({ players, type, count: counts[players]?.[type] ?? 0 });
}
