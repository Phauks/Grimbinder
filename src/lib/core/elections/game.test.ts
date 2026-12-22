import { describe, expect, it } from 'vitest';
import {
	act,
	seatView,
	startGame,
	startProblem,
	tableView,
	waitingOn,
	type Action,
	type ElectionGame
} from './game.ts';
import { electionRules } from './rules.ts';

// What the rules decide is tested beside the game's file (secret-hitler.tests.json); here is what
// each seat and the table may see, the deck, and saved games. Rules from
// https://secrethitler.io/rules (mechanics only, paraphrased in rules.ts).
const rules = electionRules('secret-hitler')!;
const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo'];

/** A fixed random so a test reads the same every run. */
function seeded(seed = 1) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

/** A game at `players` with known roles, leader 0 and a deck read top first. */
function table(players: number, roles: string[], deck: string[] = []): ElectionGame {
	const game = startGame(rules, NAMES.slice(0, players), seeded());
	return {
		...game,
		roles,
		leader: 0,
		deck: [...deck, ...Array<string>(17).fill('fascist')].slice(0, 17)
	};
}

function run(game: ElectionGame, steps: [number, Action][]): ElectionGame {
	let at = game;
	for (const [by, action] of steps) {
		const next = act(at, by, action, seeded());
		if (typeof next === 'string') throw new Error(`${by} ${action.kind}: ${next}`);
		at = next;
	}
	return at;
}

const allVote = (game: ElectionGame, yes: boolean): [number, Action][] =>
	waitingOn(game).map((seat) => [seat, { kind: 'vote', yes }]);

/** Elect `partner` with leader `leader`, everyone voting yes. */
function elect(game: ElectionGame, partner: number): ElectionGame {
	const nominated = run(game, [[game.leader, { kind: 'nominate', seats: [partner] }]]);
	return run(nominated, allVote(nominated, true));
}

/** Elect and enact the first card of `card` in the hand. */
function legislate(game: ElectionGame, partner: number, card: string): ElectionGame {
	const elected = elect(game, partner);
	const keep = elected.hand.indexOf(card);
	const drop = keep === 0 ? 1 : 0;
	const passed = run(elected, [[elected.leader, { kind: 'discard', index: drop }]]);
	return run(passed, [[partner, { kind: 'enact', index: passed.hand.indexOf(card) }]]);
}

const FIVE = ['liberal', 'liberal', 'liberal', 'fascist', 'hitler'];

describe('deal', () => {
	it('starts with 6 Liberal and 11 Fascist policies', () => {
		const game = startGame(rules, NAMES.slice(0, 5), seeded());
		expect(game.deck.filter((c) => c === 'liberal')).toHaveLength(6);
		expect(game.deck.filter((c) => c === 'fascist')).toHaveLength(11);
	});

	it('refuses tables outside 5 to 10 and blank or repeated names', () => {
		expect(startProblem(rules, NAMES.slice(0, 4))).toBe('players');
		expect(startProblem(rules, [...NAMES, 'Kim'])).toBe('players');
		expect(startProblem(rules, ['Ana', 'ana', 'Cy', 'Dee', 'Eve'])).toBe('names');
		expect(startProblem(rules, ['Ana', ' ', 'Cy', 'Dee', 'Eve'])).toBe('names');
	});
});

describe('elections', () => {
	it('shows who voted but not how until every vote is in', () => {
		let game = run(table(5, FIVE), [[0, { kind: 'nominate', seats: [1] }]]);
		game = run(game, [[2, { kind: 'vote', yes: false }]]);
		const view = tableView(game);
		expect(view.voted).toEqual([false, false, true, false, false]);
		expect(JSON.stringify(view)).not.toContain('"votes"');
	});
});

describe('policies and powers', () => {
	it('hands the President 3, the Chancellor 2, and nobody else any', () => {
		const game = elect(table(5, FIVE, ['liberal', 'fascist', 'fascist']), 2);
		expect(seatView(game, 0).hand).toEqual(['liberal', 'fascist', 'fascist']);
		expect(seatView(game, 2).hand).toEqual([]);
		const passed = run(game, [[0, { kind: 'discard', index: 1 }]]);
		expect(seatView(passed, 0).hand).toEqual([]);
		expect(seatView(passed, 2).hand).toEqual(['liberal', 'fascist']);
		expect(JSON.stringify(tableView(passed))).not.toContain('"hand"');
	});

	it('reshuffles the discards when fewer than 3 policies are left', () => {
		let game = table(5, FIVE);
		game = { ...game, deck: game.deck.slice(0, 3), discard: Array<string>(11).fill('liberal') };
		game = legislate(game, 2, 'fascist');
		expect(game.deck.length).toBeGreaterThanOrEqual(3);
		expect(game.deck.length + game.discard.length).toBe(13);
	});
});

describe('saved games', () => {
	it('reads a game this build saved, and nothing else', async () => {
		const { readElectionGame } = await import('./game.ts');
		const game = startGame(rules, NAMES.slice(0, 5), seeded());
		expect(readElectionGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
		expect(readElectionGame({ ...game, version: 0 })).toBeUndefined();
		expect(readElectionGame({ ...game, game: 'chess' })).toBeUndefined();
		expect(readElectionGame({ ...game, dead: [] })).toBeUndefined();
		expect(readElectionGame('game')).toBeUndefined();
	});

	it('keeps the file it started with when the app does not bring the game', async () => {
		const { readElectionGame } = await import('./game.ts');
		const own = { ...rules, id: 'my-election', name: 'My election' };
		const game = startGame(own, NAMES.slice(0, 5), seeded());
		expect(game.rules).toEqual(own);
		expect(readElectionGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
		expect(readElectionGame({ ...game, rules: { ...own, setup: undefined } })).toBeUndefined();
		// A bundled game's rules come from the app, never from what was saved.
		expect(startGame(rules, NAMES.slice(0, 5), seeded()).rules).toBeUndefined();
	});
});
