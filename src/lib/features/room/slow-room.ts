import type { GameId } from '#lib/core/model/index.ts';
import type { SlowGame } from '#lib/core/sync/slow-game.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { hostRoom } from './host-storage.ts';
import type { RoomHost } from './host.svelte.ts';

/**
 * A new game is a slow one, before its screens open (plan M198): this device's room, with everyone
 * in it, is its own from now on.
 */
export async function startSlowGame(host: RoomHost, gameId: GameId, slow: SlowGame): Promise<void> {
	gameSettings.set(gameId, { slow });
	if (host.framed) return;
	// One still being opened, as for a public game, is the usual room until it is there.
	if (host.opening) await host.open();
	hostRoom.giveTo(gameId);
}
