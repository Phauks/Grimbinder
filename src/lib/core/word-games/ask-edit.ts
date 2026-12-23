/**
 * Changes to a game of questions being written (the Game designer; Trevor picked "The round,
 * screen by screen", 2026-12-23), each taking the game's parts and giving them back changed. A
 * change to one part carries to those that follow from it, so a table can still play: whoever is
 * looked for is dealt at every table, and on another side than whoever names them.
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import { ASK_PARTS } from '#lib/core/data/ruleset/ask-parts.ts';
import type { AskParts, AskSearch } from '#lib/core/data/ruleset/read-ask.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	countsBetween,
	newId,
	without,
	withoutDealt,
	withSetting,
	type Counts
} from '#lib/core/modes/table-edit.ts';
import { ASK_GAMES, askRules, dealtOf, isAskGame, type AskRole } from './ask-rules.ts';

/** The two ways the questions end. */
export type AskEnd = 'found' | 'missed';
export type AnswerCounts = NonNullable<AskParts['questions']['answers']>;

/** What a game that starts counting its answers has of each. */
const ANSWERS: AnswerCounts = { yesNo: 36, maybe: 10, soClose: 1 };

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function askDraft(game: unknown): AskParts {
	const own = isObject(game) ? game : {};
	return {
		alignments: filled(ASK_PARTS.alignments.spec, own.alignments),
		types: filled(ASK_PARTS.types.spec, own.types),
		setup: filled(ASK_PARTS.setup.spec, own.setup),
		word: filled(ASK_PARTS.word.spec, own.word),
		questions: filled(ASK_PARTS.questions.spec, own.questions),
		ending: filled(ASK_PARTS.ending.spec, own.ending)
	};
}

/** One of the app's games of questions as a new game's parts, to change from there. */
export function askStart(id: string): AskParts {
	const { alignments, types, setup, word, questions, ending } = isAskGame(id)
		? askRules(id)
		: ASK_GAMES[0]!;
	return structuredClone({ alignments, types, setup, word, questions, ending });
}

const withRole = (game: AskParts, id: string, change: (role: AskRole) => AskRole): AskParts => ({
	...game,
	types: game.types.map((r) => (r.id === id ? change(r) : r))
});

const roleOf = (game: AskParts, id: string | undefined) => game.types.find((r) => r.id === id);
const restSide = (game: AskParts) => game.types.find((r) => r.rest)?.alignment;

// Players.

/** The fewest who can play: someone for every role, and two to point at beside the finder. */
export function askLeast(game: AskParts): number {
	const { setup, questions, ending, types } = game;
	const floor = ending.found.finder ? 4 : 3;
	if (setup.kind === 'table') return floor;
	const others = types.filter((r) => !r.rest).length;
	return Math.max(floor, others + (questions.answerer.hasRole ? 1 : 2));
}

/** A setup sheet gets a row for every size of table. */
export function withAskPlayers(game: AskParts, min: number, max: number): AskParts {
	const { setup } = game;
	return {
		...game,
		setup:
			setup.kind === 'table'
				? { ...setup, min, max, counts: countsBetween(setup.counts, min, max) }
				: { ...setup, min, max }
	};
}

export const withAskCounts = (game: AskParts, counts: Counts): AskParts =>
	game.setup.kind === 'table' ? { ...game, setup: { ...game.setup, counts } } : game;

/** Never fewer players than the game's roles need. */
function seated(game: AskParts): AskParts {
	const { min, max } = game.setup;
	const least = askLeast(game);
	return min < least ? withAskPlayers(game, least, Math.max(least, max)) : game;
}

// Teams and roles.

export const askTeamUsed = ({ types }: AskParts, id: string): boolean =>
	types.some((role) => role.alignment === id);

const searches = ({ ending: { found, missed } }: AskParts): AskSearch[] =>
	missed ? [found, missed] : [found];

/** Whether the game needs the role: everyone else's, the last who knows the word, or looked for. */
export const isAskNeeded = (game: AskParts, { id, rest, card }: AskRole): boolean =>
	!!rest ||
	(card === 'word' && isLastToKnow(game, id)) ||
	searches(game).some(({ seek, by }) => id === seek || id === by);

const isLastToKnow = ({ types }: AskParts, id: string): boolean =>
	!types.some((role) => role.card === 'word' && role.id !== id);

/** A role more, that doesn't know the word; a setup sheet deals none of it yet. */
export function withNewAskRole(game: AskParts, name: string): AskParts {
	const alignment = restSide(game) ?? game.alignments[0]?.id ?? '';
	const id = newId(name, game.types);
	return seated({
		...game,
		types: [...game.types, { id, one: name, many: name, alignment, card: 'none' }]
	});
}

export function withoutAskRole(game: AskParts, id: string): AskParts {
	const { setup, types } = game;
	const rest = types.find((r) => r.rest)?.id;
	return {
		...game,
		types: types.filter((role) => role.id !== id),
		setup:
			setup.kind === 'table' ? { ...setup, counts: withoutDealt(setup.counts, id, rest) } : setup
	};
}

// Cards.

/** Whether a role's card can change: the rest never know the word, and someone else must. */
export const canChangeCard = (game: AskParts, { id, rest, card }: AskRole): boolean =>
	!rest && !(card === 'word' && isLastToKnow(game, id));

export const withAskCard = (game: AskParts, id: string, card: AskRole['card']): AskParts =>
	withRole(game, id, (role) => (canChangeCard(game, role) ? { ...role, card } : role));

export const withNeverAnswers = (game: AskParts, id: string, on: boolean): AskParts =>
	withRole(game, id, (role) =>
		role.rest ? role : withSetting(role, 'neverAnswers', on || undefined)
	);

/** Whether a side's cards may name each other: not where most of the table is on it. */
export const canBeInformed = (game: AskParts, team: string): boolean => restSide(game) !== team;

export const withInformed = (game: AskParts, team: string, on: boolean): AskParts => ({
	...game,
	alignments: game.alignments.map((side) =>
		side.id === team && canBeInformed(game, team)
			? withSetting(side, 'informed', on || undefined)
			: side
	)
});

// The questions.

export const withAnswerer = (
	game: AskParts,
	change: Partial<AskParts['questions']['answerer']>
): AskParts => {
	const answerer = { ...game.questions.answerer, ...change };
	if (!answerer.hasRole) delete answerer.hasRole;
	return seated({ ...game, questions: { ...game.questions, answerer } });
};

export const withAskSeconds = (game: AskParts, seconds: number): AskParts => ({
	...game,
	questions: { ...game.questions, seconds }
});

/** Answers counted on the phone, or aloud and as many as they like. */
export const withAnswers = (game: AskParts, on: boolean): AskParts => ({
	...game,
	questions: withSetting(
		game.questions,
		'answers',
		on ? (game.questions.answers ?? ANSWERS) : undefined
	)
});

export const withAnswerCount = (
	game: AskParts,
	answer: keyof AnswerCounts,
	count: number
): AskParts => ({
	...game,
	questions: {
		...game.questions,
		answers: { ...(game.questions.answers ?? ANSWERS), [answer]: count }
	}
});

// What follows them.

/** The roles every table is dealt, the rest left out: those that may be looked for. */
export function alwaysDealt(game: AskParts): AskRole[] {
	const { min, max } = game.setup;
	const others = game.types.filter((role) => !role.rest);
	if (game.setup.kind === 'free') return others;
	const tables = Array.from({ length: max - min + 1 }, (_, i) => new Map(dealtOf(game, min + i)));
	return others.filter((role) => tables.every((row) => row.get(role.id)));
}

/** Who may name a role: everyone, unless it is on the rest's side, or a role of another side. */
export function namersOf(game: AskParts, seek: string): { everyone: boolean; roles: AskRole[] } {
	const side = roleOf(game, seek)?.alignment;
	return {
		everyone: side !== restSide(game),
		roles: alwaysDealt(game).filter((role) => role.alignment !== side)
	};
}

/** The roles someone may name: one no other role could, on the rest's side, can't be. */
export const soughtFor = (game: AskParts): AskRole[] =>
	alwaysDealt(game).filter(({ id }) => {
		const { everyone, roles } = namersOf(game, id);
		return everyone || roles.length > 0;
	});

/** Whether whoever found the word may be voted on first: everyone names one player. */
export const canVoteFinder = (game: AskParts): boolean => {
	const { seek, by } = game.ending.found;
	if (by !== undefined) return false;
	const { min, max } = game.setup;
	return Array.from({ length: max - min + 1 }, (_, i) => dealtOf(game, min + i)).every((row) =>
		row.every(([id, count]) => id !== seek || count === 1)
	);
};

/** A search as the other parts of the game allow it: a namer on another side, a clock for one. */
function searched<S extends AskSearch>(game: AskParts, search: S): S {
	const { everyone, roles } = namersOf(game, search.seek);
	const named = search.by !== undefined && roles.some((role) => role.id === search.by);
	const by = named ? search.by : everyone ? undefined : roles[0]?.id;
	const next = withSetting(search, 'by', by);
	return by === undefined ? (without(next, 'seconds') as S) : next;
}

/** Changes whom the table looks for once the questions end this way, and who names them. */
export function withSearch(game: AskParts, end: AskEnd, change: Partial<AskSearch>): AskParts {
	const now = game.ending[end];
	if (!now) return game;
	const next = { ...now, ...change };
	for (const key of ['by', 'seconds'] as const) if (next[key] === undefined) delete next[key];
	return settled({ ...game, ending: { ...game.ending, [end]: next } });
}

export function withFinder(game: AskParts, on: boolean): AskParts {
	const found = withSetting(game.ending.found, 'finder', (on && canVoteFinder(game)) || undefined);
	return seated({ ...game, ending: { ...game.ending, found } });
}

/** When the word isn't found: everyone loses, or a role is looked for. */
export function withMissed(game: AskParts, on: boolean): AskParts {
	if (!on) return { ...game, ending: withSetting(game.ending, 'missed', undefined) };
	// The one the table can name by pointing, where there is one.
	const seek = soughtFor(game).find(({ id }) => namersOf(game, id).everyone) ?? soughtFor(game)[0];
	if (!seek) return game;
	const missed = game.ending.missed ?? { seek: seek.id };
	return settled({ ...game, ending: { ...game.ending, missed } });
}

/** The searches as the game's roles and sides allow, and no finder where they don't. */
function settled(game: AskParts): AskParts {
	const { found, missed } = game.ending;
	const next: AskParts = {
		...game,
		ending: {
			found: searched(game, found),
			...(missed ? { missed: searched(game, missed) } : {})
		}
	};
	if (!next.ending.found.finder || canVoteFinder(next)) return next;
	return { ...next, ending: { ...next.ending, found: without(next.ending.found, 'finder') } };
}

/** Each side has something for the table to read when it wins: `lineOf` its name to start. */
export const withAskLines = (game: AskParts, lineOf: (team: string) => string): AskParts => ({
	...game,
	alignments: game.alignments.map((team) =>
		team.winLine ? team : { ...team, winLine: lineOf(team.name) }
	)
});
