import { expect, it } from 'vitest';
import { act, startGame, tableView, waitingOn, type Action, type ElectionGame } from './game.ts';
import { electionRules } from './rules.ts';

// What the rules decide is tested beside the game's file (avalon.tests.json); here is what the
// table may never see. Rules from https://rulespal.com/resistance-avalon/rulebook.
const rules = electionRules('avalon')!;
const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const ROLES = ['merlin', 'servant', 'servant', 'assassin', 'minion'];

function does(game: ElectionGame, by: number, action: Action): ElectionGame {
	const next = act(game, by, action, () => 0);
	if (typeof next === 'string') throw new Error(`${by} ${action.kind}: ${next}`);
	return next;
}

it('never shows the table who played which quest card', () => {
	let game: ElectionGame = { ...startGame(rules, NAMES, () => 0), roles: ROLES, leader: 0 };
	game = does(game, 0, { kind: 'nominate', seats: [1, 3] });
	for (const seat of waitingOn(game)) game = does(game, seat, { kind: 'vote', yes: true });
	const succeeds = does(game, 3, { kind: 'play', card: 'success' });
	game = does(game, 3, { kind: 'play', card: 'fail' });
	expect(tableView(game).played).toEqual([false, false, false, true, false]);
	expect(tableView(game)).toEqual(tableView(succeeds));
	game = does(game, 1, { kind: 'play', card: 'success' });
	expect(tableView(game).log.at(-1)).not.toHaveProperty('played');
});
