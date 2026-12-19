import {
	seatingFromSetup,
	type SeatingFrom
} from '#lib/features/grimoire/seats/seating-mode.svelte.ts';
import type { SetupGamePort } from './game-port.ts';

/**
 * Arrange seats from Characters or the draw (Trevor, 2026-10-31 on Characters; 2026-11-06 on
 * the draw too): opens the board in Seating, whose Done comes back to `from`. Characters shows
 * it as a header icon, the draw in its ⋯ (Trevor, 2026-12-18: three icons at most).
 */
export async function arrangeSeats(port: SetupGamePort, from: SeatingFrom): Promise<void> {
	const game = port.game;
	if (!game) return;
	await port.flush();
	await seatingFromSetup(game.gameId, from);
}
