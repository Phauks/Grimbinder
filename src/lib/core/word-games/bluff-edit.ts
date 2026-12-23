/**
 * Changes to a game of made-up answers being written (the Game designer), each taking the
 * game's parts and giving them back changed (`ask-edit.ts` has a game of questions').
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import { BLUFF_PARTS } from '#lib/core/data/ruleset/bluff-parts.ts';
import type { BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { withSetting } from '#lib/core/modes/table-edit.ts';
import { BLUFF_GAMES, bluffRules, isBluffGame } from './bluff-rules.ts';

type Turns = BluffParts['turns'];
type Small = NonNullable<Turns['small']>;

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function bluffDraft(game: unknown): BluffParts {
	const own = isObject(game) ? game : {};
	return {
		types: filled(BLUFF_PARTS.types.spec, own.types),
		setup: filled(BLUFF_PARTS.setup.spec, own.setup),
		answers: filled(BLUFF_PARTS.answers.spec, own.answers),
		turns: filled(BLUFF_PARTS.turns.spec, own.turns),
		points: filled(BLUFF_PARTS.points.spec, own.points)
	};
}

/** One of the app's games of made-up answers as a new game's parts, to change from there. */
export function bluffStart(id: string): BluffParts {
	const { types, setup, answers, turns, points } = isBluffGame(id)
		? bluffRules(id)
		: BLUFF_GAMES[0]!;
	return structuredClone({ types, setup, answers, turns, points });
}

/** The kind of question setup starts with; every kind when undefined. */
export const withKind = (game: BluffParts, kind: string | undefined): BluffParts => ({
	...game,
	answers: withSetting(game.answers, 'kind', kind)
});

/** How often each player guesses; setup never starts with more than the most. */
export function withTurns(game: BluffParts, change: Partial<Pick<Turns, 'most' | 'first'>>) {
	const turns: Turns = { ...game.turns, ...change };
	const first = Math.min(turns.first, turns.most);
	const small = turns.small && {
		...turns.small,
		first: Math.min(turns.small.first, turns.most)
	};
	return { ...game, turns: { ...turns, first, ...(small ? { small } : {}) } };
}

/** A small table starting with a number of its own: up to how many players, 0 for none. */
export function withSmall(game: BluffParts, change: Partial<Small>): BluffParts {
	const small = { ...(game.turns.small ?? { upTo: 0, first: game.turns.first }), ...change };
	return { ...game, turns: withSetting(game.turns, 'small', small.upTo ? small : undefined) };
}
