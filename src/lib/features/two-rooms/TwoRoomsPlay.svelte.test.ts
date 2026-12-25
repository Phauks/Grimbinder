import { roomsRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { roomsParty, type RoomIndex } from '#lib/core/two-rooms/two-rooms.ts';
import TwoRoomsPlay from './TwoRoomsPlay.svelte';

const rules = roomsRules();
const { seatView, start, tableView } = roomsParty(rules);
const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];

// Every message from the room brings a new table, such as the other leader's pick.
it('keeps a leader’s half-made pick when the room sends its table again', async () => {
	const state = {
		...start({ rounds: 3, extras: [], seconds: [60, 60, 60] }, NAMES, () => 0, 0),
		rooms: [0, 0, 0, 1, 1, 1] as RoomIndex[],
		phase: 'pick' as const,
		leaders: [0, 3] as [number, number]
	};
	const props = () => ({
		rules,
		table: tableView(state, 0),
		mine: seatView(state, 0, 0),
		received: 0,
		hosting: false,
		act: () => {},
		onnewgame: () => {}
	});
	const screen = render(TwoRoomsPlay, props());
	const send = screen.getByRole('button', { name: 'Send hostages' });
	await expect.element(send).toBeDisabled();
	await screen.getByTestId('table-seat-1').click();
	await expect.element(send).toBeEnabled();
	await screen.rerender(props());
	await expect.element(send).toBeEnabled();
});
