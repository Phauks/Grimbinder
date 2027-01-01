/** Whole games of cards, each move as a device sends it, and what each device is sent. */
import { describe, expect, it } from 'vitest';
import { changed } from '#lib/core/data/ruleset/read.test-support.ts';
import { deckOf, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
import { collected, roundPoints, startTricks, type TrickGame } from './game.ts';
import {
	momentOf,
	parseTrickAction,
	trickAct,
	trickParty,
	trickSeatView,
	trickTableView,
	waitingFor,
	type TrickAction
} from './party.ts';
import { HEARTS, heartsRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { MASKS, rulesOf } from './trick-files.test-support.ts';

/** The same numbers every run (mulberry32). */
function seeded(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const names = (count: number) => Array.from({ length: count }, (_, i) => `P${i + 1}`);

type Move = { [A in TrickAction as A['type']]: Omit<A, 'at'> }[TrickAction['type']];
/** The game after a move now, which must be allowed. */
function move(game: TrickGame, by: number | 'host', action: Move, random = seeded(1)): TrickGame {
	const next = trickAct(game, by, { at: momentOf(game), ...action } as TrickAction, random);
	if (typeof next === 'string') throw new Error(next);
	return next;
}
const refused = (game: TrickGame, by: number | 'host', action: Move) =>
	trickAct(game, by, { at: momentOf(game), ...action } as TrickAction, seeded(1));

/** Any move `seat` can make now, powers now and then. */
function anyMove(game: TrickGame, seat: number, random: () => number): TrickGame {
	const view = trickSeatView(game, seat);
	const one = <V>(from: readonly V[]) => from[Math.floor(random() * from.length)];
	if (view.offered) return move(game, seat, { type: 'keep', power: one(view.offered) });
	if (game.phase === 'pass') {
		const { count } = { count: trickTableView(game).sends.reduce((n, s) => n + s.count, 0) };
		return move(game, seat, { type: 'pass', cards: view.hand.slice(0, count) });
	}
	if (view.withPower.length && random() < 0.5)
		return move(game, seat, { type: 'play', card: one(view.withPower), power: true });
	return move(game, seat, { type: 'play', card: one(view.may) });
}

/** Someone tries their power before or after a trick, on anything. */
function tryPower(game: TrickGame, random: () => number): TrickGame {
	const seat = Math.floor(random() * game.players.length);
	const one = <V>(from: readonly V[]) => from[Math.floor(random() * from.length)];
	const next = trickAct(
		game,
		seat,
		{
			type: 'power',
			at: momentOf(game),
			suit: one(game.rules.deck.suits).id,
			seat: Math.floor(random() * game.players.length),
			card: one(game.hands[seat])
		},
		random
	);
	return typeof next === 'string' ? game : next;
}

function playOut(rules: TrickRules, players: number, seed: number, each: (g: TrickGame) => void) {
	const random = seeded(seed);
	let game = startTricks(rules, names(players), random);
	for (let moves = 0; game.phase !== 'done'; moves++) {
		if (moves > 20_000) throw new Error('the game never ends');
		each(game);
		if (random() < 0.3) game = tryPower(game, random);
		const waiting = waitingFor(game);
		game = waiting.length
			? anyMove(game, waiting[0], random)
			: move(game, 0, { type: 'next' }, random);
	}
	return game;
}

describe('whole games', () => {
	const everyCard = (game: TrickGame) =>
		[...game.hands.flat(), ...game.won.flat(), ...game.trick.plays.map((p) => p.card)].sort();

	it.each([3, 4, 5, 6])('of cards and powers end, no card lost, with %i players', (players) => {
		const rules = rulesOf(MASKS);
		const deck = [...deckOf(rules, players)].sort();
		const seen = new Set<string>();
		for (let seed = 1; seed <= 25; seed++) {
			const game = playOut(rules, players, seed * 31 + players, (g) => {
				if (g.phase === 'round') return;
				expect(everyCard(g)).toEqual(deck);
				if (waitingFor(g).length && g.phase === 'play')
					expect(trickSeatView(g, waitingFor(g)[0]).may).not.toEqual([]);
			});
			game.twists.forEach((t) => seen.add(t));
			expect(new Set(game.twists).size).toBe(5);
			expect(game.scores).toHaveLength(5);
			expect(trickTableView(game).winners.length).toBeGreaterThan(0);
		}
		expect(seen.size).toBe(MASKS.twists.length);
	});

	it('of Hearts share out 26 points a round, until someone has 100', () => {
		const game = playOut(heartsRules(), 4, 7, () => {});
		for (const round of game.scores) expect([26, 78]).toContain(round.reduce((a, b) => a + b, 0));
		expect(Math.max(...trickTableView(game).points)).toBeGreaterThanOrEqual(100);
	});
});

describe('what each device is sent', () => {
	it('its own hand and nobody else’s', () => {
		const game = startTricks(heartsRules(), names(4), seeded(3));
		const sent = JSON.stringify([trickTableView(game), trickSeatView(game, 0)]);
		for (const card of game.hands[0]) expect(sent).toContain(`"${card}"`);
		for (const card of game.hands.slice(1).flat()) expect(sent).not.toContain(`"${card}"`);
	});

	it('not what another player passes, nor a card played face down', () => {
		const rules = rulesOf({ ...MASKS, powers: undefined, end: { rounds: 1, wins: 'fewest' } });
		let game = startTricks(rules, names(4), seeded(3));
		game = { ...game, twists: ['hidden'], phase: 'pass' };
		const given = game.hands[1].slice(0, 2);
		game = move(game, 1, { type: 'pass', cards: given });
		expect(trickSeatView(game, 1).passing).toEqual(given);
		expect(JSON.stringify([trickTableView(game), trickSeatView(game, 0)])).not.toContain(given[0]);

		for (const seat of waitingFor(game)) game = anyMove(game, seat, seeded(1));
		const [leader] = waitingFor(game);
		game = anyMove(game, leader, seeded(1));
		const [second] = waitingFor(game);
		const [card] = trickSeatView(game, second).may;
		game = move(game, second, { type: 'play', card });
		const table = trickTableView(game);
		expect(table.trick[0].card).toBeDefined();
		expect(table.trick[1]).toEqual({ seat: second });
		expect(trickSeatView(game, second).down).toBe(card);
		expect(JSON.stringify(trickSeatView(game, leader))).not.toContain(card);
	});
});

describe('a move', () => {
	const table = (hands: string[][], more: Partial<TrickGame> = {}): TrickGame => ({
		...startTricks(rulesOf(MASKS), names(hands.length), seeded(1)),
		phase: 'play',
		twists: ['plain'],
		hands,
		trick: { leader: 0, plays: [] },
		...more
	});
	const powers = (...ids: string[]) => ids.map((id) => [id]);
	const hands = [
		['moons-3', 'masks-2'],
		['moons-9', 'cats-8'],
		['leaves-1', 'cats-4']
	];

	it('is refused out of turn, off suit, twice, or late', () => {
		const game = table(hands);
		expect(refused(game, 1, { type: 'play', card: 'moons-9' })).toBe('seat');
		expect(refused(game, 0, { type: 'play', card: 'masks-2' })).toBe('card');
		expect(refused(game, 0, { type: 'play', card: 'moons-9' })).toBe('card');
		const next = move(game, 0, { type: 'play', card: 'moons-3' });
		expect(refused(next, 1, { type: 'play', card: 'cats-8' })).toBe('card');
		expect(
			trickAct(next, 1, { type: 'play', at: momentOf(game), card: 'moons-9' }, seeded(1))
		).toBe('phase');
	});

	it('breaks a closed suit only when played by someone who could not follow', () => {
		const first = table([
			['masks-1', 'masks-2'],
			['moons-1', 'moons-2'],
			['cats-1', 'cats-2']
		]);
		const led = move(first, 0, { type: 'play', card: 'masks-1' });
		expect(led.broken).toEqual([]);
		const second = table([
			['moons-1', 'moons-2'],
			['masks-1', 'masks-2'],
			['cats-1', 'cats-2']
		]);
		const on = move(second, 0, { type: 'play', card: 'moons-1' });
		expect(move(on, 1, { type: 'play', card: 'masks-1' }).broken).toEqual(['masks']);
	});

	it('uses a power once a round', () => {
		const game = table(hands, { powers: powers('reverse', 'name-suit', 'name-leader') });
		const turned = move(game, 0, { type: 'power' });
		expect(trickTableView(turned).reversed).toBe(true);
		expect(refused(turned, 0, { type: 'power' })).toBe('power');
		// The leader has no Cats, and Masks are closed: neither spends it.
		const told = move(turned, 1, { type: 'power', suit: 'cats' });
		expect(trickTableView(told).lacks).toEqual(['cats']);
		expect(trickSeatView(told, 1).canUse).toBe(true);
		expect(refused(told, 1, { type: 'power', suit: 'cats' })).toBe('suit');
		expect(refused(told, 1, { type: 'power', suit: 'masks' })).toBe('closed');
		const named = move(told, 1, { type: 'power', suit: 'moons' });
		expect(trickTableView(named).lacks).toEqual(['cats']);
		expect(trickSeatView(named, 0).may).toEqual(['moons-3']);
		// Another leader would undo it.
		expect(trickSeatView(named, 2).canUse).toBe(false);
		expect(refused(named, 2, { type: 'power', seat: 2 })).toBe('phase');
		expect(waitingFor(move(turned, 2, { type: 'power', seat: 2 }))).toEqual([2]);
	});

	it('plays a card with its power: any worth nothing, or a low one as 0', () => {
		const game = table(hands, { powers: powers('zero', 'any-card', 'swap') });
		const led = move(game, 0, { type: 'play', card: 'moons-3', power: true });
		expect(trickTableView(led).trick).toEqual([{ seat: 0, card: 'moons-3', zero: true }]);
		// The Cat 8 is worth 5, so it still can't be thrown.
		expect(trickSeatView(led, 1).withPower).toEqual(['moons-9']);
	});

	it('takes back a card once the trick is full, which can change who takes it', () => {
		const game = table(
			[
				['moons-3', 'cats-1'],
				['moons-9', 'moons-2'],
				['leaves-1', 'cats-4']
			],
			{ powers: powers('zero', 'swap', 'redeal') }
		);
		let on = move(game, 0, { type: 'play', card: 'moons-3' });
		on = move(on, 1, { type: 'play', card: 'moons-9' });
		on = move(on, 2, { type: 'play', card: 'leaves-1' });
		expect(trickTableView(on).taker).toBe(1);
		// Only whoever took it may deal it out again.
		expect(trickSeatView(on, 2).canUse).toBe(false);
		expect(refused(on, 2, { type: 'power' })).toBe('phase');
		expect(trickSeatView(on, 1)).toMatchObject({ canUse: true, withPower: ['moons-2'] });
		const swapped = move(on, 1, { type: 'power', card: 'moons-2' });
		expect(trickTableView(swapped).taker).toBe(0);
		expect(swapped.hands[1]).toEqual(['moons-9']);
	});

	it('from the host plays for whoever everyone waits for', () => {
		const game = table(hands);
		expect(refused(game, 1, { type: 'skip' })).toBe('host');
		expect(waitingFor(move(game, 'host', { type: 'skip' }))).toEqual([1]);
	});

	it('is read only when it has the right shape', () => {
		expect(parseTrickAction({ type: 'play', at: 1, card: 'a-1', more: 1 })).toEqual({
			type: 'play',
			at: 1,
			card: 'a-1'
		});
		for (const raw of [
			null,
			{ type: 'play', card: 'a-1' },
			{ type: 'play', at: 1, card: 3 },
			{ type: 'pass', at: 1, cards: 'a-1' },
			{ type: 'power', at: 1, seat: -1 },
			{ type: 'deal', at: 1 }
		])
			expect(parseTrickAction(raw)).toBeNull();
	});
});

describe('a round’s points', () => {
	const masks = ['masks-1', 'masks-2', 'masks-3', 'masks-4', 'masks-5', 'masks-6'];
	const rest = ['masks-7', 'masks-8', 'masks-9', 'masks-10', 'cats-8'];
	const won = (cards: string[][], twist: string): TrickGame => ({
		...startTricks(rulesOf(MASKS), names(3), seeded(1)),
		twists: [twist],
		hands: [[], [], []],
		won: cards,
		taken: cards.map((c) => (c.length ? 1 : 0))
	});
	it.each<[string, string[][], string, number[]]>([
		['each card', [['masks-1', 'cats-8', 'cats-2'], ['masks-2'], []], 'plain', [6, 1, 0]],
		['the round card’s change', [['cats-8', 'cats-2'], ['masks-2'], []], 'cats', [7, 1, 0]],
		['no trick', [['masks-1'], ['masks-2'], []], 'no-trick', [1, 1, 5]],
		['winning every one', [[...masks, ...rest], ['cats-1'], []], 'plain', [-10, 0, 0]],
		['or not, when the round says', [[...masks, ...rest], [], []], 'no-all', [15, 0, 0]]
	])('count %s', (_, cards, twist, points) => {
		expect(roundPoints(won(cards, twist))).toEqual(points);
	});

	it('count the cards left in hand', () => {
		const game = won([['masks-1'], [], []], 'late');
		expect(roundPoints({ ...game, hands: [[], ['masks-2'], []] })).toEqual([1, 1, 0]);
	});

	it('break a tie by the rounds without any, when the file says', () => {
		const last: TrickGame = {
			...won([['cats-1'], ['cats-2'], ['masks-1']], 'plain'),
			round: 5,
			twists: ['', '', '', '', 'plain'],
			phase: 'trick',
			taker: 0,
			scores: [
				[1, 2, 9],
				[1, 0, 9]
			]
		};
		expect(trickTableView(collected(last)).winners).toEqual([1]);
	});
});

describe('the room’s rules', () => {
	it('start only with a table the file takes', () => {
		const party = trickParty(heartsRules());
		expect(party.parseSetup(undefined, 2)).toBeNull();
		expect(party.parseSetup(undefined, 4)).toEqual({});
		expect(party.reads?.(party.start({}, names(4), seeded(1), 0))).toBe(true);
	});
});

describe('the file', () => {
	const issues = (changes: Record<string, unknown>, file: unknown = HEARTS) => {
		try {
			rulesOf(changed(file, changes));
			return '';
		} catch (e) {
			return (e as Error).message;
		}
	};
	it.each<[string, Record<string, unknown>, string]>([
		['a part left out', { deck: undefined }, 'deck: missing'],
		['more players than cards', { 'setup.max': 10, 'deck.high': 3 }, 'not enough cards'],
		['a pass larger than a hand', { pass: [[{ count: 20, to: 'left' }]] }, 'pass: too many cards'],
		['an unknown suit', { 'play.closed': ['stars'] }, 'play.closed: no suit “stars”'],
		['an unknown card', { 'points.cards': { 'spades-1': 1 } }, 'points.cards: no card “spades-1”'],
		['a lead nobody may hold', { 'deck.without': undefined }, 'lead.card: may not be dealt at 3'],
		['a game that never ends', { end: { wins: 'most' } }, 'end: needs rounds or points']
	])('is refused with %s', (_, changes, issue) => {
		expect(issues(changes)).toContain(issue);
	});

	it('is refused with too few powers or round cards', () => {
		expect(issues({ 'powers.offer': 2 }, MASKS)).toContain('powers.cards: at least 12');
		expect(issues({ 'end.rounds': 20 }, MASKS)).toContain('twists: not enough');
	});
});
