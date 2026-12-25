import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { seatView, startGame, tableView, type ElectionGame } from '#lib/core/elections/game.ts';
import { electionRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
import ElectionTurn from './ElectionTurn.svelte';

const rules = electionRules('dry-county');
const picks = new SeatPicks();

/** What seat 0's phone shows of a game. */
const shown = (game: ElectionGame) => ({
	rules,
	table: tableView(game),
	mine: seatView(game, 0),
	picks,
	onact: () => {}
});

describe('ElectionTurn', () => {
	it('keeps the card a player picked while others on the quest play theirs', async () => {
		const names = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
		const start = startGame(rules, names, () => 0.5);
		const quest: ElectionGame = { ...start, phase: 'quest', leader: 0, nominated: [0, 1] };
		const screen = render(ElectionTurn, shown(quest));
		const card = screen.getByTestId('election-card-0');
		await card.click();
		await expect.element(card).toHaveAttribute('aria-pressed', 'true');

		// Ben plays: the table comes again, in the same step.
		await screen.rerender(shown({ ...quest }));
		await expect.element(card).toHaveAttribute('aria-pressed', 'true');

		// The next quest starts with nothing picked.
		await screen.rerender(shown({ ...quest, round: quest.round + 1 }));
		await expect.element(card).toHaveAttribute('aria-pressed', 'false');
	});
});
