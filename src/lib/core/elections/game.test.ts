import { describe, expect, it } from 'vitest';
import {
	act,
	nominees,
	seatView,
	startGame,
	startProblem,
	tableView,
	waitingOn,
	type Action,
	type ElectionGame
} from './game.ts';
import { electionRules, trackPowers } from './rules.ts';

// Rules from https://secrethitler.io/rules (mechanics only, paraphrased in rules.ts).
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
const SEVEN = ['liberal', 'liberal', 'liberal', 'liberal', 'fascist', 'fascist', 'hitler'];

describe('deal', () => {
	it('deals each table size the roles the rules list', () => {
		for (let players = 5; players <= 10; players++) {
			const game = startGame(rules, NAMES.slice(0, players), seeded(players));
			const count = (role: string) => game.roles.filter((r) => r === role).length;
			expect(game.roles).toHaveLength(players);
			expect(count('hitler')).toBe(1);
			expect(count('liberal')).toBe(rules.setup.counts[players]!.liberal);
			expect(count('fascist')).toBe(rules.setup.counts[players]!.fascist);
		}
	});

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

	it('shows Hitler the Fascists only at 5 or 6 players', () => {
		expect(seatView(table(5, FIVE), 4).knows).toEqual([{ seat: 3, role: 'fascist' }]);
		expect(seatView(table(7, SEVEN), 6).knows).toEqual([]);
		expect(seatView(table(7, SEVEN), 4).knows).toEqual([
			{ seat: 5, role: 'fascist' },
			{ seat: 6, role: 'hitler' }
		]);
		expect(seatView(table(7, SEVEN), 0).knows).toEqual([]);
	});
});

describe('elections', () => {
	it('keeps the last Chancellor, and above 5 living the last President, off the ballot', () => {
		const seven = legislate(table(7, SEVEN, ['liberal', 'liberal', 'liberal']), 3, 'liberal');
		expect(seven.leader).toBe(1);
		expect(nominees(seven)).not.toContain(3);
		expect(nominees(seven)).not.toContain(0);
		const five = legislate(table(5, FIVE, ['liberal', 'liberal', 'liberal']), 3, 'liberal');
		expect(nominees(five)).not.toContain(3);
		expect(nominees(five)).toContain(0);
	});

	it('elects on more than half yes, and a tie fails', () => {
		let game = run(table(6, [...FIVE, 'liberal']), [[0, { kind: 'nominate', seats: [1] }]]);
		game = run(
			game,
			[0, 1, 2].map((s) => [s, { kind: 'vote', yes: true }] as [number, Action])
		);
		game = run(
			game,
			[3, 4, 5].map((s) => [s, { kind: 'vote', yes: false }] as [number, Action])
		);
		expect(game.phase).toBe('nominate');
		expect(game.failed).toBe(1);
		expect(game.leader).toBe(1);
	});

	it('enacts the top policy with no power after 3 failed elections, and forgets term limits', () => {
		let game = legislate(
			table(7, SEVEN, ['liberal', 'liberal', 'liberal', 'fascist']),
			3,
			'liberal'
		);
		for (let i = 0; i < 3; i++) {
			const nominated = run(game, [
				[game.leader, { kind: 'nominate', seats: [nominees(game)[0]!] }]
			]);
			game = run(nominated, allVote(nominated, false));
		}
		expect(game.enacted.fascist).toBe(1);
		expect(game.failed).toBe(0);
		expect(game.lastPartner).toBeUndefined();
		expect(game.phase).toBe('nominate');
		expect(game.log.at(-1)).toMatchObject({ kind: 'enacted', card: 'fascist', forced: true });
	});

	it('shows who voted but not how until every vote is in', () => {
		let game = run(table(5, FIVE), [[0, { kind: 'nominate', seats: [1] }]]);
		game = run(game, [[2, { kind: 'vote', yes: false }]]);
		const view = tableView(game);
		expect(view.voted).toEqual([false, false, true, false, false]);
		expect(JSON.stringify(view)).not.toContain('"votes"');
	});

	it('refuses moves out of turn', () => {
		const game = table(5, FIVE);
		expect(act(game, 1, { kind: 'nominate', seats: [2] }, seeded())).toBe('not-your-turn');
		expect(act(game, 0, { kind: 'nominate', seats: [0] }, seeded())).toBe('not-eligible');
		expect(act(game, 0, { kind: 'vote', yes: true }, seeded())).toBe('not-now');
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

	it('gives each table size its own Fascist track powers', () => {
		expect(trackPowers(rules, 'fascist', 5)).toEqual([
			null,
			null,
			'peek',
			'execute',
			'execute',
			null
		]);
		expect(trackPowers(rules, 'fascist', 8)).toEqual([
			null,
			'investigate',
			'special-election',
			'execute',
			'execute',
			null
		]);
		expect(trackPowers(rules, 'fascist', 9)[0]).toBe('investigate');
	});

	it('lets the President investigate a team, once a seat, and only they learn it', () => {
		let game: ElectionGame = { ...table(7, SEVEN), enacted: { liberal: 0, fascist: 1 } };
		game = legislate(game, 3, 'fascist');
		expect(game.phase).toBe('power');
		expect(game.power).toBe('investigate');
		game = run(game, [[0, { kind: 'power', seat: 4 }]]);
		expect(seatView(game, 0).learned).toEqual([{ kind: 'team', seat: 4, team: 'fascist' }]);
		expect(seatView(game, 1).learned).toEqual([]);
		expect(game.investigated).toEqual([4]);
	});

	it('returns the lead after a special election to the left of the President who called it', () => {
		let game: ElectionGame = { ...table(7, SEVEN), enacted: { liberal: 0, fascist: 2 } };
		game = legislate(game, 3, 'fascist');
		game = run(game, [[0, { kind: 'power', seat: 5 }]]);
		expect(game.leader).toBe(5);
		game = legislate(game, 2, 'fascist');
		expect(game.phase).toBe('power');
		game = run(game, [[5, { kind: 'power', seat: 4 }]]);
		expect(game.leader).toBe(1);
	});

	it('shows the top 3 to the President on a peek', () => {
		let game: ElectionGame = {
			...table(5, FIVE, ['fascist', 'fascist', 'fascist', 'liberal', 'liberal', 'fascist']),
			enacted: { liberal: 0, fascist: 2 }
		};
		game = legislate(game, 2, 'fascist');
		expect(seatView(game, 0).peek).toEqual(['liberal', 'liberal', 'fascist']);
		expect(seatView(game, 1).peek).toEqual([]);
		game = run(game, [[0, { kind: 'power' }]]);
		expect(seatView(game, 0).peek).toEqual([]);
		expect(seatView(game, 0).learned).toEqual([
			{ kind: 'top', cards: ['liberal', 'liberal', 'fascist'] }
		]);
	});

	it('wins for the Liberals when Hitler is executed', () => {
		let game: ElectionGame = { ...table(5, FIVE), enacted: { liberal: 0, fascist: 3 } };
		game = legislate(game, 2, 'fascist');
		expect(game.power).toBe('execute');
		game = run(game, [[0, { kind: 'power', seat: 4 }]]);
		expect(game.winner).toEqual({ team: 'liberal', reason: 'killed' });
		expect(tableView(game).roles).toEqual(FIVE);
	});

	it('takes an executed player out of the vote and the ballot', () => {
		let game: ElectionGame = { ...table(5, FIVE), enacted: { liberal: 0, fascist: 3 } };
		game = legislate(game, 2, 'fascist');
		game = run(game, [[0, { kind: 'power', seat: 3 }]]);
		expect(game.dead[3]).toBe(true);
		expect(nominees(game)).not.toContain(3);
		const nominated = run(game, [[game.leader, { kind: 'nominate', seats: [0] }]]);
		expect(waitingOn(nominated)).not.toContain(3);
	});

	it('wins for the Fascists when Hitler is elected Chancellor after 3 Fascist policies', () => {
		const game = elect({ ...table(5, FIVE), enacted: { liberal: 0, fascist: 3 } }, 4);
		expect(game.winner).toEqual({ team: 'fascist', reason: 'elected' });
		const early = elect({ ...table(5, FIVE), enacted: { liberal: 0, fascist: 2 } }, 4);
		expect(early.winner).toBeUndefined();
	});

	it('wins on 5 Liberal or 6 Fascist policies', () => {
		const liberal = legislate(
			{ ...table(5, FIVE, ['liberal', 'liberal', 'liberal']), enacted: { liberal: 4, fascist: 0 } },
			2,
			'liberal'
		);
		expect(liberal.winner).toEqual({ team: 'liberal', reason: 'track' });
		const fascist = legislate(
			{ ...table(5, FIVE), enacted: { liberal: 0, fascist: 5 } },
			2,
			'fascist'
		);
		expect(fascist.winner).toEqual({ team: 'fascist', reason: 'track' });
	});

	it('opens the veto at 5 Fascist policies; agreed, it discards both and moves the tracker', () => {
		const four = elect({ ...table(5, FIVE), enacted: { liberal: 0, fascist: 4 } }, 2);
		const passedFour = run(four, [[0, { kind: 'discard', index: 0 }]]);
		expect(act(passedFour, 2, { kind: 'veto' }, seeded())).toBe('veto-locked');

		let game = elect({ ...table(5, FIVE), enacted: { liberal: 0, fascist: 5 } }, 2);
		game = run(game, [
			[0, { kind: 'discard', index: 0 }],
			[2, { kind: 'veto' }]
		]);
		expect(tableView(game).veto).toBe('asked');
		const refused = run(game, [[0, { kind: 'veto-answer', agree: false }]]);
		expect(refused.phase).toBe('partner-cards');
		expect(act(refused, 2, { kind: 'veto' }, seeded())).toBe('veto-locked');
		const agreed = run(game, [[0, { kind: 'veto-answer', agree: true }]]);
		expect(agreed.failed).toBe(1);
		expect(agreed.enacted.fascist).toBe(5);
		expect(agreed.phase).toBe('nominate');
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
