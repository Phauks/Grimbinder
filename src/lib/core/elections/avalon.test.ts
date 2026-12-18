import { describe, expect, it } from 'vitest';
import {
	act,
	nominees,
	seatView,
	startGame,
	tableView,
	waitingOn,
	type Action,
	type ElectionGame
} from './game.ts';
import { questsAt, electionRules } from './rules.ts';

// Rules from https://rulespal.com/resistance-avalon/rulebook (mechanics only, paraphrased in
// game.ts): the good and evil counts and each quest's team by table size, two fails on the
// fourth quest at seven or more, five rejected teams in a row, and the Assassin's last chance.
const rules = electionRules('avalon')!;
const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo'];
const FIVE = ['merlin', 'servant', 'servant', 'assassin', 'minion'];
const SEVEN = ['merlin', 'servant', 'servant', 'servant', 'assassin', 'minion', 'minion'];

function seeded(seed = 1) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

function table(roles: string[]): ElectionGame {
	return { ...startGame(rules, NAMES.slice(0, roles.length), seeded()), roles, leader: 0 };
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

/** The leader sends `team` on the quest, everyone approves, and each plays its card. */
function quest(game: ElectionGame, team: number[], fails: number[] = []): ElectionGame {
	const nominated = run(game, [[game.leader, { kind: 'nominate', seats: team }]]);
	const approved = run(nominated, allVote(nominated, true));
	return run(
		approved,
		team.map((seat) => [seat, { kind: 'play', card: fails.includes(seat) ? 'fail' : 'success' }])
	);
}

describe('Avalon', () => {
	it('deals the published good and evil counts, with Merlin and the Assassin always', () => {
		const evil = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 } as const;
		for (const [players, count] of Object.entries(evil)) {
			const game = startGame(rules, NAMES.slice(0, Number(players)), seeded());
			const roles = game.roles;
			expect(roles.filter((r) => r === 'assassin' || r === 'minion')).toHaveLength(count);
			expect(roles).toContain('merlin');
			expect(roles).toContain('assassin');
		}
	});

	it('sizes each quest by table, and the fourth needs two fails from seven players', () => {
		expect(questsAt(rules, 5).map((q) => q.size)).toEqual([2, 3, 2, 3, 3]);
		expect(questsAt(rules, 7).map((q) => q.size)).toEqual([2, 3, 3, 4, 4]);
		expect(questsAt(rules, 10).map((q) => q.size)).toEqual([3, 4, 4, 5, 5]);
		expect(questsAt(rules, 6).map((q) => q.fails)).toEqual([1, 1, 1, 1, 1]);
		expect(questsAt(rules, 7).map((q) => q.fails)).toEqual([1, 1, 1, 2, 1]);
	});

	it('shows Merlin and the evil team who is evil, but not as which role', () => {
		const game = table(FIVE);
		expect(seatView(game, 0).knows).toEqual([
			{ seat: 3, team: 'evil' },
			{ seat: 4, team: 'evil' }
		]);
		expect(seatView(game, 3).knows).toEqual([{ seat: 4, team: 'evil' }]);
		expect(seatView(game, 1).knows).toEqual([]);
	});

	it('lets the leader put themselves on a team of the quest size', () => {
		const game = table(FIVE);
		expect(nominees(game)).toEqual([0, 1, 2, 3, 4]);
		expect(act(game, 0, { kind: 'nominate', seats: [0] }, seeded())).toBe('not-eligible');
		expect(act(game, 0, { kind: 'nominate', seats: [0, 0] }, seeded())).toBe('not-eligible');
		const next = run(game, [[0, { kind: 'nominate', seats: [0, 3] }]]);
		expect(tableView(next).nominated).toEqual([0, 3]);
	});

	it('gives a good seat on the quest only Success to play', () => {
		const nominated = run(table(FIVE), [[0, { kind: 'nominate', seats: [1, 3] }]]);
		const game = run(nominated, allVote(nominated, true));
		expect(game.phase).toBe('quest');
		expect(seatView(game, 1)).toMatchObject({ hand: ['success', 'fail'], unplayable: ['fail'] });
		expect(seatView(game, 3)).toMatchObject({ hand: ['success', 'fail'], unplayable: [] });
		expect(seatView(game, 2).hand).toEqual([]);
		expect(act(game, 1, { kind: 'play', card: 'fail' }, seeded())).toBe('no-such-card');
		expect(act(game, 2, { kind: 'play', card: 'success' }, seeded())).toBe('not-your-turn');
	});

	it('sinks a quest on one fail, and shows the table only the count', () => {
		const game = quest(table(FIVE), [1, 3], [3]);
		const view = tableView(game);
		expect(view.quests[0]?.result).toBe('fail');
		expect(view.enacted).toMatchObject({ success: 0, fail: 1 });
		expect(view.log.at(-1)).toMatchObject({
			kind: 'quest',
			quest: 1,
			cards: { success: 1, fail: 1 }
		});
		expect(JSON.stringify(view.log.at(-1))).not.toContain('"played"');
		expect(view.leader).toBe(1);
	});

	it('needs two fails on the fourth quest at seven players', () => {
		let game = table(SEVEN);
		game = quest(game, [0, 1]);
		game = quest(game, [0, 1, 2]);
		game = quest(game, [4, 5, 6], [4]);
		game = quest(game, [0, 1, 2, 4], [4]);
		expect(
			tableView(game)
				.quests.slice(0, 4)
				.map((q) => q.result)
		).toEqual(['success', 'success', 'fail', 'success']);
	});

	it('gives evil the game on five rejected teams in a row', () => {
		let game = table(FIVE);
		for (let i = 0; i < 5; i++) {
			const nominated = run(game, [[game.leader, { kind: 'nominate', seats: [0, 1] }]]);
			game = run(nominated, allVote(nominated, false));
		}
		expect(game.winner).toEqual({ team: 'evil', reason: 'rejected' });
	});

	it('gives evil the game on three failed quests', () => {
		let game = table(FIVE);
		game = quest(game, [3, 4], [3]);
		game = quest(game, [2, 3, 4], [4]);
		game = quest(game, [3, 4], [3]);
		expect(game.winner).toEqual({ team: 'evil', reason: 'track' });
	});

	it('gives the Assassin the last chance after three successes: naming Merlin wins', () => {
		let game = table(FIVE);
		game = quest(game, [0, 1]);
		game = quest(game, [0, 1, 2]);
		game = quest(game, [1, 2]);
		expect(game.phase).toBe('last-chance');
		expect(waitingOn(game)).toEqual([3]);
		expect(tableView(game).targets).toEqual([0, 1, 2]);
		expect(act(game, 3, { kind: 'name', seat: 4 }, seeded())).toBe('not-eligible');
		const named = run(game, [[3, { kind: 'name', seat: 0 }]]);
		expect(named.winner).toEqual({ team: 'evil', reason: 'named' });
		const missed = run(game, [[3, { kind: 'name', seat: 1 }]]);
		expect(missed.winner).toEqual({ team: 'good', reason: 'missed' });
		expect(tableView(missed).roles).toEqual(FIVE);
	});
});
