import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { RoomPlayer } from './player.svelte.ts';
import { rateGame } from './rate-game.svelte.ts';
import FeedbackSheet from './FeedbackSheet.svelte';

describe('FeedbackSheet', () => {
	it('opens again with what was just sent, before the room has answered', async () => {
		// The room's view never gets the feedback here: its answer is still on the way.
		const player = {
			status: 'open',
			view: { endedGameId: 'game-1' },
			sendFeedback: () => true
		} as unknown as RoomPlayer;
		const screen = render(FeedbackSheet, { player, open: true });
		await screen.getByRole('button', { name: 'Star 4' }).click();
		await screen.getByRole('button', { name: 'Send' }).click();
		await expect.element(screen.getByTestId('feedback-sheet')).not.toBeInTheDocument();
		await screen.rerender({ player, open: true });
		await expect.element(screen.getByTestId('feedback-rating')).toHaveTextContent('4 of 5');
	});

	it('opens with the star tapped over the board, and asks no more once sent', async () => {
		const player = {
			status: 'open',
			view: { endedGameId: 'game-2' },
			sendFeedback: () => true
		} as unknown as RoomPlayer;
		rateGame.start(5);
		const screen = render(FeedbackSheet, { player, open: true });
		await expect.element(screen.getByTestId('feedback-rating')).toHaveTextContent('5 of 5');
		expect(rateGame.wasAsked('game-2')).toBe(false);
		await screen.getByRole('button', { name: 'Send' }).click();
		expect(rateGame.wasAsked('game-2')).toBe(true);
	});
});
