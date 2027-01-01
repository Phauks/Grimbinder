/**
 * A trick-taking card game played by its file (`data/ruleset/trick-parts.ts`, plan M244): deal,
 * pass, play tricks, count what was won, and deal again until the file says it is over. The code
 * names no game, suit or card.
 */
import {
	deckOf,
	rankOf,
	suitOf,
	type TrickParts,
	type TrickRules
} from '#lib/core/data/ruleset/read-trick.ts';
import type { PlayRules, PowerEffect } from '#lib/core/data/ruleset/trick-parts.ts';
import { pick, playersProblem, type Random } from '#lib/core/word-games/table.ts';
import { playable, suitLed, trickWinner, type Played, type Trick } from './trick.ts';

export const TRICK_FORMAT = 1;

/**
 * Players keep a power, pass cards, and play; `trick` shows a full trick and `round` a finished
 * round, each until someone goes on.
 */
export type TrickPhase = 'choose' | 'pass' | 'play' | 'trick' | 'round' | 'done';

export type Send = TrickParts['pass'][number][number];
export type Twist = TrickParts['twists'][number];
export type Power = TrickParts['powers']['cards'][number];

export interface TrickGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof TRICK_FORMAT;
	/** The game, by its file's id. */
	game: string;
	/** The file it is played from: a game keeps the one it began with. */
	rules: TrickRules;
	players: string[];
	phase: TrickPhase;
	/** Which round this is, from 1. */
	round: number;
	dealer: number;
	/** Each round's card, by id, drawn as the game starts; none in a game without. */
	twists: string[];
	/** The powers each player may keep, then the one they kept. */
	powers: string[][];
	/** Who has used their power this round. */
	spent: boolean[];
	hands: string[][];
	/** The cards each player has set aside to pass, while everyone chooses. */
	passing: (string[] | null)[];
	/** Who led the round's first trick. */
	starter: number;
	trick: Trick;
	/** Who took the trick on show. */
	taker?: number;
	/** Tricks finished this round. */
	tricks: number;
	/** The cards each player has won this round, and in how many tricks. */
	won: string[][];
	taken: number[];
	/** Closed suits that may now be led. */
	broken: string[];
	/** Each finished round's points, by seat. */
	scores: number[][];
}

const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

export function shuffled<V>(items: readonly V[], random: Random): V[] {
	const left = [...items];
	const out: V[] = [];
	while (left.length) out.push(...left.splice(pick(left.length, random), 1));
	return out;
}

/** This round's card. */
export const twistOf = ({ rules, twists, round }: TrickGame): Twist | undefined =>
	rules.twists.find((t) => t.id === twists[round - 1]);

/** How tricks are played this round: the game's rules, with the round card's over them. */
export const playRules = (game: TrickGame): PlayRules => ({
	...game.rules.play,
	...twistOf(game)?.play
});

/** A player's power, once everyone has kept one. */
export const powerOf = (game: TrickGame, seat: number): Power | undefined =>
	game.phase === 'choose'
		? undefined
		: game.rules.powers.cards.find((p) => p.id === game.powers[seat][0]);

/** A power's effect while its player may still use it this round. */
const ready = (game: TrickGame, seat: number): PowerEffect | undefined =>
	game.spent[seat] ? undefined : powerOf(game, seat)?.does;

/** The cards everyone passes now: the round's, or the round card's after each trick. */
export function sendsNow(game: TrickGame): readonly Send[] {
	if (game.tricks) return playRules(game).pass ?? [];
	const twist = twistOf(game)?.pass;
	if (twist) return twist;
	const { pass } = game.rules;
	return pass.length ? pass[(game.round - 1) % pass.length] : [];
}

export function seatTo(to: Send['to'], seat: number, players: number): number {
	const steps = { left: 1, right: players - 1, across: Math.floor(players / 2) };
	return (seat + steps[to]) % players;
}

/** What keeps the setup from starting, or none. */
export const trickProblem = (
	{ setup: { min, max } }: Pick<TrickParts, 'setup'>,
	players: readonly string[]
): 'players' | 'names' | undefined => playersProblem(players, min, max);

/** A card for each round, the last from every card and the rest from those not kept for it. */
function drawTwists({ twists, end }: TrickRules, random: Random): string[] {
	if (!twists.length || !end.rounds) return [];
	const finals = twists.filter((t) => t.final);
	const last = shuffled(finals.length ? finals : twists, random)[0];
	const rest = shuffled(
		twists.filter((t) => !t.final && t !== last),
		random
	);
	return [...rest.slice(0, end.rounds - 1), last].map((t) => t.id);
}

/** A new game, dealt. Throws on a setup with a problem. */
export function startTricks(
	rules: TrickRules,
	names: readonly string[],
	random: Random = Math.random
): TrickGame {
	const problem = trickProblem(rules, names);
	if (problem) throw new Error(`${rules.id} setup: ${problem}`);
	const players = names.map((n) => n.trim());
	const { offer, cards } = rules.powers;
	const powers = shuffled(
		cards.map((c) => c.id),
		random
	);
	const dealt = players.map((_, seat) => powers.slice(seat * offer, (seat + 1) * offer));
	const game = deal(
		{
			format: TRICK_FORMAT,
			game: rules.id,
			rules,
			players,
			round: 1,
			dealer: pick(players.length, random),
			twists: drawTwists(rules, random),
			powers: dealt,
			scores: []
		},
		random
	);
	return cards.length && offer > 1 ? { ...game, phase: 'choose' } : game;
}

type Between = Pick<
	TrickGame,
	'format' | 'game' | 'rules' | 'players' | 'round' | 'dealer' | 'twists' | 'powers' | 'scores'
> &
	Partial<Pick<TrickGame, 'starter' | 'taker'>>;

/** The round's cards dealt, and on to passing or playing. */
function deal(game: Between, random: Random): TrickGame {
	const { rules, players } = game;
	const deck = shuffled(deckOf(rules, players.length), random);
	const size = rules.deck.deal ?? Math.floor(deck.length / players.length);
	const none = players.map(() => [] as string[]);
	return toPass({
		...game,
		phase: 'pass',
		spent: players.map(() => false),
		hands: players.map((_, seat) => sortHand(rules, deck.slice(seat * size, (seat + 1) * size))),
		passing: players.map(() => null),
		starter: starterOf(game),
		trick: { leader: 0, plays: [] },
		tricks: 0,
		won: none,
		taken: players.map(() => 0),
		broken: []
	});
}

/** Who leads the round, but for a card that does, which is found once cards are passed. */
function starterOf({ rules, players, dealer, scores, starter, taker }: Between): number {
	const after = (seat: number) => (seat + 1) % players.length;
	if (!scores.length) return after(dealer);
	if (rules.lead.by === 'last-trick') return taker ?? after(dealer);
	if (rules.lead.by !== 'fewest') return after(dealer);
	const totals = totalsOf({ players, scores });
	const least = Math.min(...totals);
	// A tie goes to the first of them to the left of whoever started last.
	const from = starter ?? dealer;
	return range(players.length)
		.map((i) => (from + 1 + i) % players.length)
		.find((seat) => totals[seat] === least)!;
}

/** A hand by suit, in the file's order, and low to high. */
export function sortHand({ deck }: Pick<TrickParts, 'deck'>, hand: readonly string[]): string[] {
	const at = (card: string) => deck.suits.findIndex((s) => s.id === suitOf(card));
	return [...hand].sort((a, b) => at(a) - at(b) || rankOf(a) - rankOf(b));
}

/** On to passing, when there is anything to pass, else to the next trick. */
function toPass(game: TrickGame): TrickGame {
	return sendsNow(game).length && game.hands[0].length
		? { ...game, phase: 'pass', passing: game.players.map(() => null) }
		: toTrick(game);
}

/**
 * A round just dealt, with what a test of the game says instead: its round card, the power each
 * player keeps, and every hand.
 */
export function dealtAs(
	game: TrickGame,
	{ twist, powers, hands }: { twist?: string; powers?: string[]; hands?: string[][] }
): TrickGame {
	return toPass({
		...game,
		twists: twist === undefined ? game.twists : game.twists.with(game.round - 1, twist),
		powers: powers ? powers.map((power) => [power]) : game.powers,
		hands: hands ? hands.map((hand) => sortHand(game.rules, hand)) : game.hands
	});
}

/** The next trick, led by whoever took the last, or by the round's starter. */
function toTrick(game: TrickGame): TrickGame {
	const { rules, hands, tricks, taker } = game;
	const { by, card } = rules.lead;
	const starter =
		tricks || by !== 'card' ? game.starter : hands.findIndex((hand) => hand.includes(card!));
	const leader = tricks ? taker! : starter;
	return { ...game, phase: 'play', starter, trick: { leader, plays: [] } };
}

/** How many cards go to each player passed to: fewer once a hand runs low. */
export const passCount = (game: TrickGame): number =>
	Math.min(
		sendsNow(game).reduce((sum, { count }) => sum + count, 0),
		game.hands[0].length
	);

/** `seat` sets cards aside, the first for the first player passed to; the last one in swaps all. */
export function passed(game: TrickGame, seat: number, cards: readonly string[]): TrickGame {
	const passing = game.passing.with(seat, [...cards]);
	if (passing.some((p) => p === null)) return { ...game, passing };
	const sends = sendsNow(game);
	const hands = game.hands.map((hand, at) => hand.filter((card) => !passing[at]!.includes(card)));
	passing.forEach((given, from) => {
		let at = 0;
		for (const { count, to } of sends) {
			hands[seatTo(to, from, hands.length)].push(...given!.slice(at, at + count));
			at += count;
		}
	});
	return toTrick({
		...game,
		hands: hands.map((hand) => sortHand(game.rules, hand)),
		passing: game.players.map(() => null)
	});
}

/** `seat` keeps one of the powers they were dealt. */
export function kept(game: TrickGame, seat: number, power: string): TrickGame {
	const powers = game.powers.with(seat, [power]);
	const next = { ...game, powers };
	return powers.every((p) => p.length === 1) ? toPass(next) : next;
}

/** How many cards a full trick has. */
const fullTrick = (game: TrickGame): number =>
	game.players.length * (playRules(game).twice ? 2 : 1);

/** Whose turn it is to play a card. */
export const turnOf = ({ trick, players }: TrickGame): number =>
	(trick.leader + trick.plays.length) % players.length;

/** The card a game's first trick must start with, while it hasn't been played. */
function firstCard({ rules, tricks, trick }: TrickGame): string | undefined {
	return rules.lead.by === 'card' && !tricks && !trick.plays.length ? rules.lead.card : undefined;
}

/** The cards `seat` may play now, without their power. */
export const mayPlay = (game: TrickGame, seat: number): string[] =>
	playable(game.trick, playRules(game), {
		seat,
		cards: game.hands[seat],
		broken: game.broken,
		first: firstCard(game)
	});

/** What a card is worth this round. */
export function cardPoints(game: TrickGame, card: string): number {
	const { points } = game.rules;
	const twist = twistOf(game)?.points;
	const suit = suitOf(card);
	return (
		twist?.cards?.[card] ??
		// A card with points of its own keeps them when a round card changes its suit's.
		points.cards?.[card] ??
		twist?.suits?.[suit] ??
		points.suits?.[suit] ??
		0
	);
}

/** The cards `seat`'s power would let them play now, beyond what they may play without it. */
export function powerPlays(game: TrickGame, seat: number): string[] {
	const does = ready(game, seat);
	if (game.phase !== 'play' || turnOf(game) !== seat) return [];
	if (does?.kind === 'zero') return mayPlay(game, seat).filter((c) => rankOf(c) <= does.most);
	if (does?.kind !== 'any-card' || !game.trick.plays.length) return [];
	return game.hands[seat].filter((card) => cardPoints(game, card) === 0);
}

/** The cards `seat` could take back theirs for, with the trick on show. */
function swaps(game: TrickGame, seat: number, not: readonly string[] = []): string[] {
	const own = game.trick.plays.findLast((p) => p.seat === seat)?.card;
	if (game.phase !== 'trick' || own === undefined || not.includes(own)) return [];
	return game.hands[seat].filter((card) => suitOf(card) === suitOf(own));
}

/** The cards `seat` may use their power with now: to play one, or to swap it for theirs. */
export function powerCards(game: TrickGame, seat: number): string[] {
	const does = ready(game, seat);
	return does?.kind === 'swap' ? swaps(game, seat, does.not) : powerPlays(game, seat);
}

/** Whether `seat` may use their power now. */
export function powerReady(game: TrickGame, seat: number): boolean {
	const does = ready(game, seat);
	const { phase, trick } = game;
	const before = phase === 'play' && !trick.plays.length;
	switch (does?.kind) {
		case undefined:
			return false;
		case 'reverse':
			return before && !trick.reversed;
		case 'above':
			return before && !trick.above;
		case 'name-suit':
			return before && trick.suit === undefined;
		case 'name-leader':
			// A suit named for the old leader would be undone.
			return before && trick.suit === undefined && !trick.lacks;
		case 'redeal':
			return (
				phase === 'trick' &&
				game.taker === seat &&
				!trick.plays.some((p) => does.not?.includes(p.card))
			);
		case 'swap':
		case 'zero':
		case 'any-card':
			return powerCards(game, seat).length > 0;
	}
}

/** `seat` plays a card, with their power or without. A full trick goes to whoever took it. */
export function played(game: TrickGame, seat: number, card: string, power = false): TrickGame {
	const rules = playRules(game);
	const zero = power && ready(game, seat)?.kind === 'zero';
	const play: Played = { seat, card, ...(zero ? { zero: true as const } : {}) };
	const suit = suitOf(card);
	// Leading a closed suit, with nothing else or by a power, doesn't open it for anyone.
	const breaks =
		!!game.trick.plays.length &&
		!!rules.closed?.includes(suit) &&
		!game.broken.includes(suit) &&
		suit !== suitLed(game.trick, rules);
	const next: TrickGame = {
		...game,
		hands: game.hands.with(
			seat,
			game.hands[seat].filter((c) => c !== card)
		),
		broken: breaks ? [...game.broken, suit] : game.broken,
		spent: power ? game.spent.with(seat, true) : game.spent,
		trick: { ...game.trick, plays: [...game.trick.plays, play] }
	};
	return next.trick.plays.length < fullTrick(game) ? next : settled(next);
}

/** The trick is full: shown, with whoever takes it. */
const settled = (game: TrickGame): TrickGame => ({
	...game,
	phase: 'trick',
	taker: trickWinner(game.trick, playRules(game))
});

/** On from a trick on show: its cards are won, and the next is led or the round is counted. */
export function collected(game: TrickGame): TrickGame {
	const taker = game.taker!;
	const cards = game.trick.plays.map((p) => p.card);
	const next: TrickGame = {
		...game,
		won: game.won.with(taker, [...game.won[taker], ...cards]),
		taken: game.taken.with(taker, game.taken[taker] + 1),
		tricks: game.tricks + 1,
		trick: { leader: taker, plays: [] }
	};
	const { keep = 0, twice } = playRules(game);
	return next.hands[0].length - keep >= (twice ? 2 : 1) ? toPass(next) : counted(next);
}

/** What each player scores for the round, the cards left in hand counted as won. */
export function roundPoints(game: TrickGame): number[] {
	const { rules, hands, taken } = game;
	const twist = twistOf(game)?.points;
	const won = game.won.map((cards, seat) => [...cards, ...hands[seat]]);
	const { all } = rules.points;
	if (all && !twist?.noAll) {
		// Every card the game itself gives points to, whatever the round card says of them.
		const { cards = {}, suits = {} } = rules.points;
		const worth = won.map((w) => w.filter((c) => (cards[c] ?? suits[suitOf(c)] ?? 0) > 0).length);
		const total = worth.reduce((a, b) => a + b, 0);
		const winner = total ? worth.indexOf(total) : -1;
		if (winner >= 0)
			return won.map((cards, seat) =>
				seat === winner ? all.winner : scored(cards, taken[seat]) + (all.others ?? 0)
			);
	}
	return won.map((cards, seat) => scored(cards, taken[seat]));

	function scored(cards: readonly string[], tricks: number): number {
		const each = twist?.trick ?? rules.points.trick ?? 0;
		const none = twist?.none ?? rules.points.none ?? 0;
		const sum = cards.reduce((n, card) => n + cardPoints(game, card), 0);
		return sum + tricks * each + (tricks ? 0 : none);
	}
}

/** The round is over: its points are counted, and the game's end is known. */
function counted(game: TrickGame): TrickGame {
	const next = { ...game, scores: [...game.scores, roundPoints(game)] };
	const { rounds, points } = game.rules.end;
	const over =
		(rounds !== undefined && game.round >= rounds) ||
		(points !== undefined && Math.max(...totalsOf(next)) >= points);
	return { ...next, phase: over ? 'done' : 'round' };
}

/** The next round, dealt by the next player round the table. */
export const nextRound = (game: TrickGame, random: Random): TrickGame =>
	deal({ ...game, round: game.round + 1, dealer: (game.dealer + 1) % game.players.length }, random);

export const totalsOf = ({ players, scores }: Pick<TrickGame, 'players' | 'scores'>): number[] =>
	players.map((_, seat) => scores.reduce((sum, round) => sum + round[seat], 0));

/** Who won, once the game is over; several on a tie. */
export function winnersOf(game: TrickGame): number[] {
	if (game.phase !== 'done') return [];
	const { wins, clean } = game.rules.end;
	const totals = totalsOf(game);
	const best = wins === 'fewest' ? Math.min(...totals) : Math.max(...totals);
	const tied = totals.flatMap((total, seat) => (total === best ? [seat] : []));
	if (!clean || tied.length < 2) return tied;
	const clears = (seat: number) => game.scores.filter((round) => round[seat] <= 0).length;
	const most = Math.max(...tied.map(clears));
	return tied.filter((seat) => clears(seat) === most);
}

/** What a power is used on: a suit, a player, or the card taken back's replacement. */
export interface PowerUse {
	suit?: string;
	seat?: number;
	card?: string;
}

/** The game after `seat` uses their power before or after a trick, or why they may not. */
export function powered(
	game: TrickGame,
	seat: number,
	{ suit, seat: target, card }: PowerUse,
	random: Random
): TrickGame | string {
	const does = ready(game, seat);
	if (!does) return 'power';
	const { trick, rules } = game;
	const spent = { ...game, spent: game.spent.with(seat, true) };
	const change = (more: Partial<Trick>) => ({ ...spent, trick: { ...trick, ...more } });
	if (!powerReady(game, seat)) return 'phase';
	switch (does.kind) {
		case 'reverse':
			return change({ reversed: true });
		case 'above':
			return change({ above: { rank: does.rank, by: seat } });
		case 'name-leader':
			if (target === undefined || !game.players[target]) return 'seat';
			return change({ leader: target });
		case 'name-suit': {
			if (!rules.deck.suits.some((s) => s.id === suit)) return 'suit';
			if (trick.lacks?.includes(suit!)) return 'suit';
			const held = game.hands[trick.leader].filter((c) => suitOf(c) === suit);
			// The table hears that the leader has none, and another suit is named.
			if (!held.length)
				return { ...game, trick: { ...trick, lacks: [...(trick.lacks ?? []), suit!] } };
			const may = mayPlay(game, trick.leader).map(suitOf);
			const closed = playRules(game).closed?.includes(suit!) && !game.broken.includes(suit!);
			return closed && !may.includes(suit!) ? 'closed' : change({ suit });
		}
		case 'swap': {
			if (card === undefined || !powerCards(game, seat).includes(card)) return 'card';
			const at = trick.plays.findLastIndex((p) => p.seat === seat);
			const own = trick.plays[at].card;
			const hand = [...game.hands[seat].filter((c) => c !== card), own];
			return settled({
				...spent,
				hands: game.hands.with(seat, sortHand(rules, hand)),
				trick: { ...trick, plays: trick.plays.with(at, { seat, card }) }
			});
		}
		case 'redeal': {
			const cards = shuffled(
				trick.plays.map((p) => p.card),
				random
			);
			const each = cards.length / game.players.length;
			return {
				...spent,
				phase: 'play',
				hands: game.hands.map((hand, at) =>
					sortHand(rules, [...hand, ...cards.slice(at * each, (at + 1) * each)])
				),
				trick: { leader: seat, plays: [] },
				taker: undefined
			};
		}
		// These are used as the card is played (`played`).
		case 'zero':
		case 'any-card':
			return 'phase';
	}
}

/** A saved game of `id`, or none when it is not one this build plays (another format). */
export function readTrickGame(raw: unknown, id: string): TrickGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<TrickGame>;
	const reads =
		game.format === TRICK_FORMAT && game.game === id && !!game.rules && Array.isArray(game.hands);
	return reads ? (game as TrickGame) : undefined;
}
