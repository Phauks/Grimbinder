/**
 * A one night game of cards (Trevor, 2026-12-18: "ultimate werewolf and cheese thief", the One
 * Night Ultimate Werewolf style game): one card each and some in the centre; one night in a
 * fixed wake order, where cards are looked at and swapped; then one vote, everyone at once. Your
 * role is the card you hold at the end. What each role does is the game file's (`night.cards`).
 *
 * In the first round of the night each player sees their card and makes their move (a copy, a
 * swap); in the second each sees what their role learns and makes any look. Choices may come in
 * any order: moves are made in wake order, so what anyone sees is what the card showed at their
 * role's turn.
 */
import type { CardNight } from '#lib/core/data/ruleset/read-night.ts';
import { pick, playersProblem, type Random } from '../word-games/table.ts';
import { dayClock } from './day-clock.ts';
import {
	endSeat,
	gameOf,
	nightResult,
	otherSeats,
	readShared,
	rulesOf,
	seatsOf,
	tookOut,
	votedOut,
	type NightGame,
	type NightResult
} from './night.ts';
import { cardsOf, roleOf, type NightRules } from './rules.ts';

export const CARDS_FORMAT = 2;

type Wake = CardNight['wakes'][number];

/** The most copies of a role a game may hold. */
export const mostOf = (rules: NightRules, role: string): number => roleOf(rules, role).most ?? 1;

/** A card: its role, and on a copying card the role it copied, which it now is. */
export interface Card {
	role: string;
	copy?: string;
}
/** What a card is at the end: a copying card is what it copied. */
export const cardRole = (card: Card): string => card.copy ?? card.role;

/**
 * A player's night choices. Places are seats `0` to players - 1, then the centre cards after
 * them. `copy` is whose card a copying role copies; `move` a swap (one seat, two seats or one
 * centre card), none to skip an optional one; `look` the cards looked at.
 */
export interface NightChoice {
	copy?: number;
	move?: number[];
	look?: number[];
}

export interface CardGame extends NightGame {
	format: typeof CARDS_FORMAT;
	/** Every card as dealt: one per seat, then the centre. */
	dealt: Card[];
	choices: NightChoice[];
}

export interface CardSetup {
	players: readonly string[];
	/** The day clock in seconds, any length the host likes (Trevor, 2026-12-18); 0 for none. */
	clockSeconds?: number;
	/** How many of each role's card. */
	cards: Readonly<Record<string, number>>;
}

export const cardCount = (rules: NightRules, cards: CardSetup['cards']): number =>
	rules.types.reduce((sum, { id }) => sum + (cards[id] ?? 0), 0);

/** What keeps the setup from starting, or none. */
export function setupProblem(
	rules: NightRules,
	setup: CardSetup
): 'players' | 'names' | 'cards' | undefined {
	const count = setup.players.length;
	if (count < rules.setup.min || count > rules.setup.max) return 'players';
	const players = playersProblem(setup.players);
	if (players) return players;
	const tooMany = rules.types.some(({ id }) => (setup.cards[id] ?? 0) > mostOf(rules, id));
	const need = count + cardsOf(rules).centre;
	return tooMany || cardCount(rules, setup.cards) !== need ? 'cards' : undefined;
}

/** A new game from its setup, the cards shuffled and dealt. Throws on a setup with a problem. */
export function startCards(
	rules: NightRules,
	setup: CardSetup,
	random: Random = Math.random
): CardGame {
	const problem = setupProblem(rules, setup);
	if (problem) throw new Error(`${rules.name} setup: ${problem}`);
	const deck = rules.types.flatMap(({ id }) =>
		Array.from({ length: setup.cards[id] ?? 0 }, () => id)
	);
	const dealt: Card[] = [];
	while (deck.length) dealt.push({ role: deck.splice(pick(deck.length, random), 1)[0] });
	return {
		...gameOf(rules),
		format: CARDS_FORMAT,
		players: setup.players.map((n) => n.trim()),
		dealt,
		choices: setup.players.map(() => ({})),
		phase: 'night',
		done: setup.players.map(() => false),
		clock: dayClock(setup.clockSeconds)
	};
}

const wakesOf = (game: CardGame): readonly Wake[] => cardsOf(rulesOf(game)).wakes;
/** What a role does in the night; none for one that never wakes. */
const wakeOf = (game: CardGame, role: string): Wake | undefined =>
	wakesOf(game).find((wake) => wake.role === role);

export const isCentre = (game: CardGame, place: number): boolean => place >= game.players.length;
export const centrePlaces = (game: CardGame): number[] =>
	Array.from({ length: cardsOf(rulesOf(game)).centre }, (_, i) => game.players.length + i);

/** Whether the seat was dealt a card that copies another's. */
export const copies = (game: CardGame, seat: number): boolean =>
	!!wakeOf(game, game.dealt[seat].role)?.copies;

/**
 * The role a seat wakes as: the card it was dealt, a copying card as what it copied. A card
 * moved earlier in the night changes nothing; each player acts for the card they saw.
 */
export function wakesAs(game: CardGame, seat: number): string {
	const target = copies(game, seat) ? game.choices[seat]?.copy : undefined;
	return game.dealt[target ?? seat].role;
}

/** The seats that wake together as `role`, one that copied it too. */
const wakeGroup = (game: CardGame, role: string): number[] =>
	seatsOf(game).filter((seat) => wakesAs(game, seat) === role);

/** What a seat's move may be: which places, how many, and whether it may skip. */
export interface Move {
	places: number[];
	count: number;
	optional: boolean;
	/** What it swaps, which says what the player is asked for. */
	with: NonNullable<Wake['swap']>['with'];
}

export function moveOf(game: CardGame, seat: number): Move | undefined {
	const swap = wakeOf(game, wakesAs(game, seat))?.swap;
	if (!swap) return undefined;
	return {
		places: swap.with === 'centre' ? centrePlaces(game) : otherSeats(game, seat),
		count: swap.with === 'two-others' ? 2 : 1,
		optional: swap.optional ?? false,
		with: swap.with
	};
}

/** What a seat may look at in the second round: one of `seats`, or `centre` centre cards. */
export interface Look {
	seats: number[];
	centre: number;
	/** It may look at none (a lone Werewolf). */
	optional: boolean;
}

export function lookOf(game: CardGame, seat: number): Look | undefined {
	const role = wakesAs(game, seat);
	const wake = wakeOf(game, role);
	if (wake?.look) {
		const seats = wake.look.player ? otherSeats(game, seat) : [];
		return { seats, centre: wake.look.centre ?? 0, optional: false };
	}
	if (wake?.alone && wakeGroup(game, role).length === 1)
		return { seats: [], centre: wake.alone, optional: true };
	return undefined;
}

const swapped = (cards: Card[], a: number, b: number) =>
	([cards[a], cards[b]] = [cards[b], cards[a]]);

/** Applies one seat's swap to `cards`. */
function applyMove(game: CardGame, cards: Card[], seat: number) {
	const move = game.choices[seat]?.move;
	const swap = wakeOf(game, wakesAs(game, seat))?.swap;
	if (!move?.length || !swap) return;
	if (swap.with !== 'two-others') swapped(cards, seat, move[0]);
	else if (move.length === 2) swapped(cards, move[0], move[1]);
}

/**
 * The cards after each role in the wake order has moved, which is when it looks, and at `dawn`.
 * A copying role moves as what it copied at its own place; the rest by the card they were dealt.
 */
export function nightCards(game: CardGame): { after: Card[][]; dawn: Card[] } {
	const cards = game.dealt.map((c) => ({ ...c }));
	const after = wakesOf(game).map((wake) => {
		for (const seat of seatsOf(game)) {
			if (game.dealt[seat].role !== wake.role) continue;
			if (wake.copies) {
				if (game.choices[seat]?.copy === undefined) continue;
				cards[seat] = { role: wake.role, copy: wakesAs(game, seat) };
			}
			applyMove(game, cards, seat);
		}
		return cards.map((c) => ({ ...c }));
	});
	return { after, dawn: cards };
}

/** What a seat learns in the second round. */
export type Learned =
	| { kind: 'nothing' }
	| { kind: 'copied'; seat: number; role: string }
	/** The other players with `role`, which may be its own. */
	| { kind: 'group'; role: string; seats: number[] }
	| { kind: 'took'; place: number; role: string }
	| { kind: 'kept' }
	| { kind: 'own'; role: string }
	| { kind: 'looked'; cards: { place: number; role: string }[] };

/** Everything a seat learns tonight, in the order it happened, its look once made. */
export function learnedBy(game: CardGame, seat: number): Learned[] {
	const { after, dawn } = nightCards(game);
	const role = wakesAs(game, seat);
	const wake = wakeOf(game, role);
	const choice = game.choices[seat] ?? {};
	/** The cards as they lay at `of`'s turn. */
	const at = (of: string) => after[wakesOf(game).findIndex((w) => w.role === of)] ?? dawn;
	// A copy acts at its own turn, so what it sees is how the cards lay then.
	const own = at(game.dealt[seat].role);
	const out: Learned[] = [];
	if (copies(game, seat) && choice.copy !== undefined)
		out.push({ kind: 'copied', seat: choice.copy, role });
	for (const seen of wake?.sees ?? [])
		out.push({ kind: 'group', role: seen, seats: wakeGroup(game, seen).filter((s) => s !== seat) });
	if (wake?.swap?.sees) {
		const place = choice.move?.[0];
		out.push(
			place === undefined ? { kind: 'kept' } : { kind: 'took', place, role: cardRole(own[seat]) }
		);
	}
	if (wake?.ownCard) out.push({ kind: 'own', role: cardRole(at(role)[seat]) });
	if (choice.look?.length)
		out.push({
			kind: 'looked',
			cards: choice.look.map((place) => ({ place, role: cardRole(own[place]) }))
		});
	return out.length ? out : [{ kind: 'nothing' }];
}

/** Whether a seat finds something out in the second round, so the first can say so. */
export function learnsLater(game: CardGame, seat: number): boolean {
	const wake = wakeOf(game, wakesAs(game, seat));
	return !!(wake?.sees || wake?.look || wake?.alone || wake?.ownCard);
}

const withChoice = (game: CardGame, seat: number, choice: NightChoice): CardGame => ({
	...game,
	choices: game.choices.map((c, s) => (s === seat ? { ...c, ...choice } : c))
});

/** The seat copies another player's card (first round). */
export const copy = (game: CardGame, seat: number, target: number): CardGame =>
	withChoice(game, seat, { copy: target });

/** A seat's swap (first round); an empty list skips an optional one. */
export const move = (game: CardGame, seat: number, places: number[]): CardGame =>
	withChoice(game, seat, { move: places });

/** What the seat looks at (second round). */
export const look = (game: CardGame, seat: number, places: number[]): CardGame =>
	withChoice(game, seat, { look: places });

/** The role a place holds at the end of the night. */
export function roleAtDawn(game: CardGame): (place: number) => string {
	const { dawn } = nightCards(game);
	return (place) => cardRole(dawn[place]);
}

/** The table voted, everyone tied for the most votes (`votedOut`). */
export const voted = (game: CardGame, most: readonly number[]): CardGame =>
	votedOut(game, most, roleAtDawn(game));

/** Someone voted out takes `target` with them (`tookOut`). */
export const took = (game: CardGame, target: number): CardGame =>
	tookOut(game, target, roleAtDawn(game));

export function result(game: CardGame): NightResult {
	const rules = rulesOf(game);
	const role = roleAtDawn(game);
	const out = new Set(game.out ?? []);
	return nightResult(
		rules,
		seatsOf(game).map((seat) => endSeat(rules, role(seat), out.has(seat)))
	);
}

/** A saved game, or none when it is not one this build plays (another format). */
export const readCards = (raw: unknown): CardGame | undefined =>
	readShared(raw, CARDS_FORMAT, ['dealt', 'choices']) as CardGame | undefined;
