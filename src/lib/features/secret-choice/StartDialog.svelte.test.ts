import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createGame } from '#lib/core/engine/index.ts';
import { chooserName } from './chooser-name.ts';
import StartDialog from './StartDialog.svelte';

it('keeps who was picked while the game goes on around it', async () => {
	let n = 0;
	const made = createGame(
		{ type: 'CreateGame', script: { meta: { name: 'Town' }, entries: [] }, playerCount: 5 },
		{ characters: new Map(), newId: () => `id${++n}`, now: () => 0, random: () => 0 }
	);
	if (!made.ok) throw new Error(made.error.message);
	const { game } = made.session;
	const screen = render(StartDialog, { open: true, game });
	await screen.getByRole('combobox', { name: 'Players' }).click();
	for (const seatId of game.seating.slice(0, 2))
		await screen.getByRole('option', { name: chooserName(game, seatId) }).click();
	const confirm = screen.getByRole('button', { name: 'Confirm', includeHidden: true });
	await expect.element(confirm).toBeEnabled();
	await screen.rerender({ open: true, game: { ...game, seating: [...game.seating] } });
	await expect.element(confirm).toBeEnabled();
});
