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

export const TRICK_FORMAT = 2;

/** What everyone chooses cards for at once before a trick, in order, as the round's rules ask. */
const STEPS = ['pass', 'aside', 'show', 'pot'] as const;
type Step = (typeof STEPS)[number];

/**
 * Players keep a power, choose cards for each step that the round has, and play; `power` waits for the
 * cards a power asks for, `trick` shows a full trick and `round` a finished round, each until
 * someone goes on.
 */
export type TrickPhase = 'choose' | Step | 'power' | 'play' | 'trick' | 'round' | 'done';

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
	/** The cards each player has chosen, while everyone chooses. */
	passing: (string[] | null)[];
	/** Cards to play once the hand runs out, by who set them aside, and whether that has come. */
	aside: string[][];
	late: boolean;
	/** The cards each player has shown everyone, which count only while they hold them. */
	shown: string[][];
	/** Face down, for whoever takes the trick. */
	pot: string[];
	/** The cards a power waits for a choice of. */
	held?: Held;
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

/** A power in the middle of being used. */
export interface Held {
	kind: 'take' | 'force' | 'gather';
	by: number;
	/** Whose cards they are. */
	from?: number;
	/** Only for `by`; none yet while everyone is giving theirs. */
	cards: string[];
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

/** How many cards each of `players` is dealt. */
export const handSize = (rules: TrickRules, players: number): number =>
	rules.deck.deal ?? Math.floor(deckOf(rules, players).length / players);

/** The round's cards dealt, and on to passing or playing. */
function deal(game: Between, random: Random): TrickGame {
	const { rules, players } = game;
	const deck = shuffled(deckOf(rules, players.length), random);
	const size = handSize(rules, players.length);
	const none = players.map(() => [] as string[]);
	return toStep({
		...game,
		phase: 'pass',
		spent: players.map(() => false),
		hands: players.map((_, seat) => sortHand(rules, deck.slice(seat * size, (seat + 1) * size))),
		passing: players.map(() => null),
		aside: none,
		late: false,
		shown: none,
		pot: [],
		held: undefined,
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

/** How many cards each player chooses at a step now; none when the round has no such step. */
function stepCount(game: TrickGame, step: Step): number {
	const { aside, show, pot = 0 } = playRules(game);
	const held = game.hands[0].length;
	if (step === 'pass') return passCount(game);
	if (step === 'pot') return Math.min(pot, held);
	if (game.tricks) return 0;
	if (step === 'show') return show ? 1 : 0;
	return aside ? (aside.count ?? Math.floor(held / 2)) : 0;
}

/** On to the next thing everyone chooses cards for, after `done`, else to the next trick. */
function toStep(game: TrickGame, done?: Step): TrickGame {
	const step = STEPS.slice(done ? STEPS.indexOf(done) + 1 : 0).find((s) => stepCount(game, s));
	return step
		? { ...game, phase: step, passing: game.players.map(() => null) }
		: toTrick({ ...game, passing: game.players.map(() => null) });
}

/**
 * A round just dealt, with what a test of the game says instead: its round card, the power each
 * player keeps, and every hand.
 */
export function dealtAs(
	game: TrickGame,
	{ twist, powers, hands }: { twist?: string; powers?: string[]; hands?: string[][] }
): TrickGame {
	return toStep({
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
	const holder = hands.findIndex((hand) => hand.includes(card!));
	// A card set aside or in the pot can't lead, so the round starts as if the file named none.
	const starter = tricks || by !== 'card' || holder < 0 ? game.starter : holder;
	const leader = tricks ? taker! : starter;
	return { ...game, phase: 'play', starter, trick: { leader, plays: [] } };
}

/** How many cards go to each player passed to: fewer once a hand runs low. */
const passCount = (game: TrickGame): number =>
	Math.min(
		sendsNow(game).reduce((sum, { count }) => sum + count, 0),
		game.hands[0].length
	);

/** Every hand without the cards its player has just chosen. */
const handsLeft = ({ hands, passing }: TrickGame): string[][] =>
	hands.map((hand, at) => hand.filter((card) => !passing[at]!.includes(card)));

const sorted = (game: TrickGame, hands: readonly string[][]): string[][] =>
	hands.map((hand) => sortHand(game.rules, hand));

/** What `seat` chooses from now, and how many; none when nobody waits for them to choose cards. */
export function taskOf(
	game: TrickGame,
	seat: number
): { cards: string[]; count: number } | undefined {
	const { phase, hands, passing, held, players } = game;
	const cards = hands[seat];
	const step = STEPS.find((s) => s === phase);
	if (step) return passing[seat] ? undefined : { cards, count: stepCount(game, step) };
	if (phase !== 'power' || !held) return undefined;
	if (held.kind === 'gather' && !held.cards.length)
		return passing[seat] ? undefined : { cards, count: 1 };
	if (held.by !== seat) return undefined;
	if (held.kind === 'take') return { cards, count: 1 };
	// Of the cards gathered, the one left over is kept.
	return { cards: held.cards, count: held.kind === 'force' ? 1 : players.length - 1 };
}

/** `seat` has chosen the cards it was asked for; the last one in goes on for everyone. */
export function gave(game: TrickGame, seat: number, cards: readonly string[]): TrickGame {
	if (game.phase === 'power' && game.held!.cards.length) return settledPower(game, cards);
	const passing = game.passing.with(seat, [...cards]);
	const next = { ...game, passing };
	if (passing.some((p) => p === null)) return next;
	const given = passing as string[][];
	switch (game.phase) {
		case 'pass':
			return toStep(swapped(next), 'pass');
		case 'aside':
			return toStep({ ...next, hands: handsLeft(next), aside: given }, 'aside');
		case 'show':
			// One card says which suit.
			return toStep(
				{
					...next,
					shown: next.hands.map((hand, at) =>
						hand.filter((card) => suitOf(card) === suitOf(given[at][0]))
					)
				},
				'show'
			);
		case 'pot':
			return toStep({ ...next, hands: handsLeft(next), pot: given.flat() }, 'pot');
		default:
			return {
				...next,
				hands: handsLeft(next),
				passing: game.players.map(() => null),
				held: { ...game.held!, cards: given.flat() }
			};
	}
}

/** Everyone's chosen cards change hands, the first for the first player passed to. */
function swapped(game: TrickGame): TrickGame {
	const hands = handsLeft(game);
	game.passing.forEach((given, from) => {
		let at = 0;
		for (const { count, to } of sendsNow(game)) {
			hands[seatTo(to, from, hands.length)].push(...given!.slice(at, at + count));
			at += count;
		}
	});
	return { ...game, hands: sorted(game, hands) };
}

/** Whoever uses a power has chosen from the cards it gave them. */
function settledPower(game: TrickGame, cards: readonly string[]): TrickGame {
	const { by, kind, from, cards: held } = game.held!;
	const next: TrickGame = {
		...game,
		phase: 'play',
		held: undefined,
		passing: game.players.map(() => null)
	};
	const [card] = cards;
	if (kind === 'force') return { ...next, trick: { ...game.trick, must: { seat: from!, card } } };
	const hands = game.hands.map((hand) => [...hand]);
	if (kind === 'take') {
		hands[by] = hands[by].filter((c) => c !== card);
		hands[from!].push(card);
	} else {
		// In turn from the next player round, the last to whoever gathered them.
		const kept = held.filter((c) => !cards.includes(c));
		[...cards, ...kept].forEach((c, i) => hands[(by + 1 + i) % hands.length].push(c));
	}
	return { ...next, hands: sorted(game, hands) };
}

/** `seat` keeps one of the powers they were dealt. */
export function kept(game: TrickGame, seat: number, power: string): TrickGame {
	const powers = game.powers.with(seat, [power]);
	const next = { ...game, powers };
	return powers.every((p) => p.length === 1) ? toStep(next) : next;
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
	const from = game.trick.must?.seat === seat ? mayPlay(game, seat) : game.hands[seat];
	return from.filter((card) => cardPoints(game, card) === 0);
}

/** The cards `seat` could take back theirs for, with the trick on show. */
function swaps(game: TrickGame, seat: number, not: readonly string[] = []): string[] {
	const own = game.trick.plays.findLast((p) => p.seat === seat)?.card;
	if (game.phase !== 'trick' || game.trick.traded) return [];
	if (own === undefined || not.includes(own)) return [];
	return game.hands[seat].filter((card) => suitOf(card) === suitOf(own));
}

/** The cards `seat` may use their power with now: to play one, or to swap it for theirs. */
export function powerCards(game: TrickGame, seat: number): string[] {
	const does = ready(game, seat);
	return does?.kind === 'swap' ? swaps(game, seat, does.not) : powerPlays(game, seat);
}

/** Whether a power has had its say on what the leader plays, which another would undo. */
const isBound = ({ trick }: TrickGame): boolean =>
	trick.suit !== undefined || !!trick.lacks || trick.must?.seat === trick.leader;

/** Whose cards `seat`, or anyone, may take or look at, at random: any but those shown to everyone. */
export function reachable(game: TrickGame, seat?: number): number[] {
	return game.players.flatMap((_, at) =>
		at === seat || !hiddenCards(game, at).length || (at === game.trick.leader && isBound(game))
			? []
			: [at]
	);
}
const hiddenCards = ({ hands, shown }: TrickGame, seat: number): string[] =>
	hands[seat].filter((card) => !shown[seat].includes(card));

/** Whether `seat` may use their power now. */
export function powerReady(game: TrickGame, seat: number): boolean {
	const does = ready(game, seat);
	const { phase, trick } = game;
	const before = phase === 'play' && !trick.plays.length;
	/** Nothing is left to choose from once all that is held are the cards set aside for the end. */
	const open = before && !(game.late && playRules(game).aside?.count !== undefined);
	switch (does?.kind) {
		case undefined:
			return false;
		case 'reverse':
			return before && !trick.reversed;
		case 'above':
			return before && !trick.above;
		case 'name-suit':
			return before && trick.suit === undefined && trick.must?.seat !== trick.leader;
		case 'name-leader':
		case 'lead-suit':
			return before && !isBound(game);
		case 'take':
			return open && reachable(game, seat).length > 0;
		case 'force':
			return open && !trick.must && reachable(game, seat).length > 0;
		case 'gather':
			return open && !trick.must && !isBound(game);
		case 'redeal':
			return (
				phase === 'trick' &&
				game.taker === seat &&
				!trick.traded &&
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
	// Leading a closed suit, with nothing else or as a power named it, doesn't open it for anyone.
	const forced = game.trick.must?.seat === seat && game.trick.must.card === card;
	const breaks =
		!!rules.closed?.includes(suit) &&
		!game.broken.includes(suit) &&
		(forced || (!!game.trick.plays.length && suit !== suitLed(game.trick, rules)));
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
	const cards = [...game.trick.plays.map((p) => p.card), ...game.pot];
	const on: TrickGame = {
		...game,
		won: game.won.with(taker, [...game.won[taker], ...cards]),
		taken: game.taken.with(taker, game.taken[taker] + 1),
		tricks: game.tricks + 1,
		pot: [],
		trick: { leader: taker, plays: [] }
	};
	const { keep = 0, twice, pot = 0, aside } = playRules(game);
	const goesOn = ({ hands }: TrickGame) => hands[0].length - keep >= (twice ? 2 : 1) + pot;
	if (goesOn(on)) return toStep(on);
	if (!on.aside[0].length) return counted(on);
	// Now for the cards set aside, by whoever plays them.
	const hands = on.hands.map((hand) => [...hand]);
	on.aside.forEach((set, seat) => {
		hands[aside?.to ? seatTo(aside.to, seat, hands.length) : seat].push(...set);
	});
	const late: TrickGame = {
		...on,
		hands: sorted(on, hands),
		aside: on.players.map(() => []),
		late: true
	};
	return goesOn(late) ? toStep(late) : counted(late);
}

/** The cards in the trick whoever took it may still have for one of theirs. */
export function tradesFor(game: TrickGame, seat: number): string[] {
	const { phase, taker, trick, hands } = game;
	const may = playRules(game).trade && phase === 'trick' && taker === seat && !trick.traded;
	if (!may || !hands[seat].length) return [];
	return trick.plays.filter((p) => p.seat !== seat).map((p) => p.card);
}

/** Whoever took the trick gives it `card` and takes `wanted` into their hand; it stays theirs. */
export function traded(game: TrickGame, seat: number, card: string, wanted: string): TrickGame {
	const { trick, hands } = game;
	const at = trick.plays.findIndex((p) => p.card === wanted);
	const hand = [...hands[seat].filter((c) => c !== card), wanted];
	return {
		...game,
		hands: hands.with(seat, sortHand(game.rules, hand)),
		trick: {
			...trick,
			plays: trick.plays.with(at, { seat: trick.plays[at].seat, card }),
			traded: true
		}
	};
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
				seat === winner ? all.winner : scored(cards, seat) + (all.others ?? 0)
			);
	}
	return won.map(scored);

	function scored(cards: readonly string[], seat: number): number {
		const tricks = taken[seat];
		const each = twist?.trick ?? rules.points.trick ?? 0;
		const none = twist?.none ?? rules.points.none ?? 0;
		const { paired, points } = pairsIn(cards, twist?.pairs ?? rules.points.pairs);
		// Whoever has the most so far is spared: everyone, before anyone has scored.
		const before = totalsOf(game);
		const twice =
			before[seat] < Math.max(...before) ? (twist?.double ?? rules.points.double ?? []) : [];
		const sum = cards
			.filter((card) => !paired.has(card))
			.reduce((n, card) => n + cardPoints(game, card) * (twice.includes(suitOf(card)) ? 2 : 1), 0);
		return points + sum + tricks * each + (tricks ? 0 : none);
	}
}

/** The cards of two suits that pair up among `cards`, equal ranks first, and what the pairs score. */
function pairsIn(
	cards: readonly string[],
	pairs: TrickParts['points']['pairs']
): { paired: ReadonlySet<string>; points: number } {
	if (!pairs) return { paired: new Set(), points: 0 };
	const of = (suit: string) => cards.filter((card) => suitOf(card) === suit);
	const [ones, others] = [of(pairs.suit), of(pairs.with)];
	const ranks = (side: readonly string[]) => new Set(side.map(rankOf));
	const [inOnes, inOthers] = [ranks(ones), ranks(others)];
	const same = ones.filter((card) => inOthers.has(rankOf(card)));
	const mates = others.filter((card) => inOnes.has(rankOf(card)));
	const left = [ones, others].map((side) =>
		side.filter((card) => !same.includes(card) && !mates.includes(card))
	);
	const more = Math.min(left[0].length, left[1].length);
	return {
		paired: new Set([...same, ...mates, ...left.flatMap((side) => side.slice(0, more))]),
		points: same.length * pairs.same + more * pairs.other
	};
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
		case 'lead-suit':
			return change({ suit: does.suit });
		case 'gather':
			return { ...spent, phase: 'power', held: { kind: 'gather', by: seat, cards: [] } };
		case 'take':
		case 'force': {
			if (target === undefined || !reachable(game, seat).includes(target)) return 'seat';
			const { kind } = does;
			const cards = shuffled(hiddenCards(game, target), random).slice(0, kind === 'force' ? 2 : 1);
			const held = { kind, by: seat, from: target, cards };
			if (kind === 'force') return { ...spent, phase: 'power', held };
			// In the hand of whoever took it, who may give back that one or another.
			const hands = game.hands
				.with(
					target,
					game.hands[target].filter((c) => !cards.includes(c))
				)
				.with(seat, sortHand(rules, [...game.hands[seat], ...cards]));
			return { ...spent, phase: 'power', hands, held };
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
