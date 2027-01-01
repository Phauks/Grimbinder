/**
 * Changes to a trick-taking game being written (the Game designer), each taking the game's parts
 * and giving them back changed (`word-games/ask-edit.ts` has a game of questions').
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import type { TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
import { TRICK_PARTS } from '#lib/core/data/ruleset/trick-parts.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { newId } from '#lib/core/modes/table-edit.ts';

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function trickDraft(game: unknown): TrickParts {
	const own = isObject(game) ? game : {};
	return {
		setup: filled(TRICK_PARTS.setup.spec, own.setup),
		deck: filled(TRICK_PARTS.deck.spec, own.deck),
		pass: filled(TRICK_PARTS.pass.spec, own.pass),
		lead: filled(TRICK_PARTS.lead.spec, own.lead),
		play: filled(TRICK_PARTS.play.spec, own.play),
		points: filled(TRICK_PARTS.points.spec, own.points),
		end: filled(TRICK_PARTS.end.spec, own.end),
		twists: filled(TRICK_PARTS.twists.spec, own.twists),
		powers: filled(TRICK_PARTS.powers.spec, own.powers ?? { offer: 1, cards: [] })
	};
}

/** A new suit, its first letter on its cards until it is given a symbol. */
export function withNewSuit(game: TrickParts, name: string): TrickParts {
	const { suits } = game.deck;
	const suit = { id: newId(name, suits), one: name, many: name, icon: name.slice(0, 1) };
	return { ...game, deck: { ...game.deck, suits: [...suits, suit] } };
}

export const withoutSuit = (game: TrickParts, id: string): TrickParts => ({
	...game,
	deck: { ...game.deck, suits: game.deck.suits.filter((suit) => suit.id !== id) }
});

/** A new round card, which changes nothing until it says what. */
export const withNewTwist = (game: TrickParts, name: string): TrickParts => ({
	...game,
	twists: [...game.twists, { id: newId(name, game.twists), name, about: '' }]
});

export const withoutTwist = (game: TrickParts, id: string): TrickParts => ({
	...game,
	twists: game.twists.filter((twist) => twist.id !== id)
});

/** A new power, which turns the order of the cards over until it says something else. */
export function withNewPower(game: TrickParts, name: string): TrickParts {
	const { cards } = game.powers;
	const power = { id: newId(name, cards), name, about: '', does: { kind: 'reverse' as const } };
	return { ...game, powers: { ...game.powers, cards: [...cards, power] } };
}

export const withoutPower = (game: TrickParts, id: string): TrickParts => ({
	...game,
	powers: { ...game.powers, cards: game.powers.cards.filter((power) => power.id !== id) }
});
