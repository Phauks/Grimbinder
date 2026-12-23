/**
 * Changes to a secret word game being written (the Game designer, Trevor, 2026-12-23: "The cards
 * players are dealt"), each taking the game's parts and giving them back changed. A change to one
 * part carries to those that follow from it, so a table can still play: one role is always
 * everyone left, someone never knows the word, and what goes only with one vote goes with it.
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import { WORD_PARTS } from '#lib/core/data/ruleset/word-parts.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { newId, without, withSetting } from '#lib/core/modes/table-edit.ts';
import { isWordGame, oddRoles, restOf, WORD_GAMES, wordRules, type WordRole } from './rules.ts';

export type Holds = WordRole['card'];
export type Points = NonNullable<WordParts['vote']['points']>;
type Count = NonNullable<WordRole['count']>;
type Rounds = NonNullable<WordParts['clues']['rounds']>;

/** What a game that starts keeping points keeps. */
const POINTS: Points = { escaped: 2, guessed: 1, caught: 1 };
const ONE: Count = { least: 1, most: 1, first: 1 };

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function draftParts(game: unknown): WordParts {
	const own = isObject(game) ? game : {};
	return {
		alignments: filled(WORD_PARTS.alignments.spec, own.alignments),
		types: filled(WORD_PARTS.types.spec, own.types),
		setup: filled(WORD_PARTS.setup.spec, own.setup),
		word: filled(WORD_PARTS.word.spec, own.word),
		clues: filled(WORD_PARTS.clues.spec, own.clues),
		vote: filled(WORD_PARTS.vote.spec, own.vote)
	};
}

/** One of the app's secret word games as a new game's parts, to change from there. */
export function startingParts(id: string): WordParts {
	const { alignments, types, setup, word, clues, vote } = isWordGame(id)
		? wordRules(id)
		: WORD_GAMES[0]!;
	return structuredClone({ alignments, types, setup, word, clues, vote });
}

const withRole = (
	game: WordParts,
	id: string,
	change: (role: WordRole) => WordRole
): WordParts => ({ ...game, types: game.types.map((r) => (r.id === id ? change(r) : r)) });

// Teams and roles.

export const teamUsed = ({ types }: WordParts, id: string): boolean =>
	types.some((role) => role.alignment === id);

/** Whether the table needs the role: everyone left has it, or no other lacks the word. */
export const isNeeded = (game: WordParts, { id, rest }: WordRole): boolean =>
	!!rest || !oddRoles(game).some((role) => role.id !== id);

/** One vote finds one role, so only a game that votes until a side has won may have more. */
export const canAddRole = ({ vote }: WordParts): boolean => vote.until === 'won';

/** A role more, on the side of those without the word, holding none. */
export function withNewRole(game: WordParts, name: string): WordParts {
	const alignment = oddRoles(game)[0]?.alignment ?? game.alignments[0]?.id ?? '';
	const id = newId(name, game.types);
	return {
		...game,
		types: [...game.types, { id, one: name, many: name, alignment, card: 'none' }]
	};
}

export const withoutRole = (game: WordParts, id: string): WordParts =>
	settled({ ...game, types: game.types.filter((role) => role.id !== id) });

/** What must hold whatever changed: one role without the word is always dealt. */
function settled(game: WordParts): WordParts {
	const odd = oddRoles(game);
	const first = odd[0];
	return first && odd.every((role) => role.count?.least === 0)
		? withCount(game, first.id, { least: 1 })
		: game;
}

// Cards.

/**
 * What a role's card holds. Only the role everyone left has holds the word, so giving it to
 * another makes that one everyone left, and the old one takes its place.
 */
export function withHolds(game: WordParts, id: string, card: Holds): WordParts {
	const role = game.types.find((r) => r.id === id);
	if (!role || role.rest) return game;
	if (card === 'word') return withRest(game, id);
	const next = withRole(game, id, (r) => ({ ...r, card }));
	// The player who writes the word writes only one.
	return card === 'near' ? withMaster(next, undefined) : next;
}

/** Everyone without another role has this one, and the word. */
export function withRest(game: WordParts, id: string): WordParts {
	const next = game.types.find((role) => role.id === id);
	const old = restOf(game);
	if (!next || next.rest) return game;
	const { card, count, guess, notFirst } = next;
	return settled({
		...game,
		types: game.types.map((role): WordRole => {
			const { id: own, one, many, alignment, called, line } = role;
			const named = {
				id: own,
				one,
				many,
				alignment,
				...(called === undefined ? {} : { called }),
				...(line === undefined ? {} : { line })
			};
			if (own === id) return { ...named, card: 'word', rest: true };
			if (own !== old?.id) return role;
			return {
				...named,
				card,
				...(count ? { count } : {}),
				...(guess ? { guess } : {}),
				...(notFirst ? { notFirst } : {})
			};
		})
	});
}

/** Whether a table may be dealt none of a role: another without the word always is. */
export const canLeaveOut = (game: WordParts, id: string): boolean =>
	oddRoles(game).some((role) => role.id !== id && role.count?.least !== 0);

/** How many of a role the host may deal, each number kept between the others. */
export function withCount(game: WordParts, id: string, change: Partial<Count>): WordParts {
	return withRole(game, id, (role) => {
		const count = { ...(role.count ?? ONE), ...change };
		if (change.least !== undefined) count.most = Math.max(count.most, count.least, 1);
		if (change.most !== undefined) count.least = Math.min(count.least, count.most);
		count.first = Math.min(count.most, Math.max(count.least, count.first));
		return withSetting(role, 'count', count.least === 1 && count.most === 1 ? undefined : count);
	});
}

export const withFlag = (
	game: WordParts,
	id: string,
	flag: 'guess' | 'notFirst',
	on: boolean
): WordParts => withRole(game, id, (role) => withSetting(role, flag, on || undefined));

// The word and the clues.

export const withWord = <K extends 'list' | 'grid'>(
	game: WordParts,
	key: K,
	value: WordParts['word'][K]
): WordParts => ({ ...game, word: withSetting(game.word, key, value) });

/** A player may write the word: with one vote, and one word for everyone who holds one. */
export const canWrite = (game: WordParts): boolean =>
	game.vote.until === 'once' && !game.types.some((role) => role.card === 'near');

/** What the player who writes the word is called; none when undefined. */
export const withMaster = (game: WordParts, one: string | undefined): WordParts => ({
	...game,
	word: withSetting(game.word, 'master', one ? { one } : undefined)
});

/** Times round the table before a vote; setup never starts with more than the most. */
export function withRounds(game: WordParts, change: Partial<Rounds>): WordParts {
	const rounds = { ...(game.clues.rounds ?? { most: 1, first: 1 }), ...change };
	rounds.first = Math.min(rounds.first, rounds.most);
	return {
		...game,
		clues: withSetting(game.clues, 'rounds', rounds.most > 1 ? rounds : undefined)
	};
}

// The vote and its points.

/** One vote finds one role, so a game with more keeps voting until a side has won. */
export const canVoteOnce = (game: WordParts): boolean => oddRoles(game).length < 2;

/** The teams whose words the table reads when they win. */
export function teamsRead(game: WordParts): string[] {
	const rest = game.types.find((role) => role.rest);
	const read = game.vote.until === 'won' ? [rest, oddRoles(game)[0]] : [rest];
	return read.flatMap((role) => (role ? [role.alignment] : []));
}

/**
 * A game that votes until a side has won says who did, so a side with no words for it gets
 * `lineOf` its name.
 */
export function withWinLines(game: WordParts, lineOf: (team: string) => string): WordParts {
	if (game.vote.until !== 'won') return game;
	const read = teamsRead(game);
	return {
		...game,
		alignments: game.alignments.map((team) =>
			read.includes(team.id) && !team.winLine ? { ...team, winLine: lineOf(team.name) } : team
		)
	};
}

export function withUntil(game: WordParts, until: WordParts['vote']['until']): WordParts {
	if (until === 'won') return withMaster({ ...game, vote: { until } }, undefined);
	return {
		...game,
		types: game.types.map((role) => without(role, 'count')),
		vote: { ...game.vote, until }
	};
}

export const withPoints = (game: WordParts, on: boolean): WordParts => ({
	...game,
	vote: withSetting(game.vote, 'points', on ? POINTS : undefined)
});

export const withPoint = (
	game: WordParts,
	key: keyof Points,
	value: number | undefined
): WordParts => ({
	...game,
	vote: {
		...game.vote,
		points: withSetting(game.vote.points ?? POINTS, key, value)
	}
});
