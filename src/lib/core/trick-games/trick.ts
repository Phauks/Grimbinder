/**
 * One trick of a trick-taking game (plan M244): which cards a player may play to it, and who
 * takes it. The rules it is played by are data (`PlayRules`): the game's own, with the round
 * card's over them and a power's over both.
 */
import { rankOf, suitOf } from '#lib/core/data/ruleset/read-trick.ts';
import type { PlayRules } from '#lib/core/data/ruleset/trick-parts.ts';

export interface Played {
	seat: number;
	card: string;
	/** A power makes it count as 0. */
	zero?: true;
}

/** A trick being played: who leads, what is down, and what powers have said of it. */
export interface Trick {
	leader: number;
	plays: readonly Played[];
	/** A power named the suit led. */
	suit?: string;
	/** Suits a power named that the leader turned out not to hold. */
	lacks?: readonly string[];
	/** A power turned the order over. */
	reversed?: true;
	/** A power makes everyone but `by` play above a rank. */
	above?: { rank: number; by: number };
	/** A power chose the card a player must play to it. */
	must?: { seat: number; card: string };
	/** Whoever took it has swapped a card for one in it. */
	traded?: true;
}

const valueOf = ({ card, zero }: Played): number => (zero ? 0 : rankOf(card));

/** The suit to follow: the first one led, or the last new one where each new suit takes over. */
export function suitLed({ plays }: Pick<Trick, 'plays'>, rules: PlayRules): string | undefined {
	if (!plays.length) return undefined;
	const first = suitOf(plays[0].card);
	if (!rules.follows) return first;
	return plays.reduce((led, { card }) => {
		const suit = suitOf(card);
		return suit === led || suit === rules.wild ? led : suit;
	}, first);
}

/** The cards that count as the suit led: its own, and the wild suit's. */
const followsSuit = (card: string, led: string, { wild }: PlayRules): boolean =>
	suitOf(card) === led || suitOf(card) === wild;

/** `cards` that `fits`, or all of them when none does: a rule followed "where able". */
function whereAble(cards: readonly string[], fits: (card: string) => boolean): readonly string[] {
	const some = cards.filter(fits);
	return some.length ? some : cards;
}

/** Each suit's highest and lowest card among `cards`. */
function endsOf(cards: readonly string[]): string[] {
	return cards.filter((card) => {
		const ranks = cards.filter((c) => suitOf(c) === suitOf(card)).map(rankOf);
		const rank = rankOf(card);
		return rank === Math.max(...ranks) || rank === Math.min(...ranks);
	});
}

export interface Hand {
	seat: number;
	cards: readonly string[];
	/** Every closed suit that has been broken this round. */
	broken: readonly string[];
	/** The card the round must start with, while it hasn't been played. */
	first?: string;
}

/** The cards `hand` may play to `trick`, in the order it holds them. */
export function playable(
	trick: Trick,
	rules: PlayRules,
	{ seat, cards, broken, first }: Hand
): string[] {
	const { must } = trick;
	if (must?.seat === seat && cards.includes(must.card)) return [must.card];
	if (first !== undefined && cards.includes(first)) return [first];
	const led = suitLed(trick, rules);
	let may: readonly string[];
	if (led === undefined) {
		const closed = rules.closed?.filter((suit) => !broken.includes(suit)) ?? [];
		may =
			trick.suit === undefined
				? whereAble(cards, (card) => !closed.includes(suitOf(card)))
				: whereAble(cards, (card) => suitOf(card) === trick.suit);
	} else {
		may = whereAble(cards, (card) => followsSuit(card, led, rules));
		if (rules.parity) {
			const odd = rankOf(trick.plays[0].card) % 2;
			may = whereAble(may, (card) => rankOf(card) % 2 === odd);
		}
	}
	const { above } = trick;
	if (above && above.by !== seat) may = whereAble(may, (card) => rankOf(card) > above.rank);
	return rules.ends ? endsOf(may) : [...may];
}

/** Whether low cards beat high ones: a power's doing, turned over again by each `flips` card. */
function isReversed({ plays, reversed }: Trick, { flips }: PlayRules): boolean {
	const flipped = flips === undefined ? 0 : plays.filter((p) => rankOf(p.card) === flips).length;
	return flipped % 2 === 1 ? !reversed : !!reversed;
}

/** The plays that can take the trick. */
function contenders(trick: Trick, rules: PlayRules, led: string): readonly Played[] {
	const { plays } = trick;
	if (rules.trump !== undefined) {
		const trumps = plays.filter(({ card }) => suitOf(card) === rules.trump);
		if (trumps.length) return trumps;
	}
	const followed = plays.filter(({ card }) => followsSuit(card, led, rules));
	if (rules.wins === 'off-suit') {
		const off = plays.filter((play) => !followed.includes(play));
		if (off.length) return off;
	}
	// Nobody followed: the furthest card of any suit takes it.
	return rules.wins === 'furthest' && followed.every((play) => play === plays[0])
		? plays
		: followed;
}

/** Who takes a full trick. Of two cards as good, the one played first does. */
export function trickWinner(trick: Trick, rules: PlayRules): number {
	const led = suitLed(trick, rules)!;
	const among = contenders(trick, rules, led);
	const low = isReversed(trick, rules) !== (rules.wins === 'lowest');
	const sign = low ? -1 : 1;

	if (rules.twice) {
		const seats = [...new Set(among.map(({ seat }) => seat))].map((seat) => {
			const values = among.filter((p) => p.seat === seat).map((p) => sign * valueOf(p));
			return { seat, sum: values.reduce((a, b) => a + b, 0), best: Math.max(...values) };
		});
		return seats.reduce((a, b) => (b.sum > a.sum || (b.sum === a.sum && b.best > a.best) ? b : a))
			.seat;
	}
	if (rules.wins === 'furthest') {
		const from = valueOf(trick.plays[0]);
		const far = (p: Played) => Math.abs(valueOf(p) - from);
		return among.reduce((a, b) =>
			far(b) > far(a) || (far(b) === far(a) && sign * valueOf(b) > sign * valueOf(a)) ? b : a
		).seat;
	}
	// A stable sort, so equal cards stay in the order they were played.
	const order = [...among].sort((a, b) => sign * (valueOf(b) - valueOf(a)));
	return (rules.wins === 'second' && order[1] ? order[1] : order[0]).seat;
}
