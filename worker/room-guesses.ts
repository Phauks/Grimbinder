/** Spectators' guesses at who is evil (src/lib/core/sync/room-guesses.ts). */
import { takeGuess } from '../src/lib/core/sync/room-guesses.ts';
import { playerView, type ClientMessage, type RoomState } from '../src/lib/core/sync/room.ts';
import { memberSockets, presentMembers, sendText } from './room-sockets.ts';

/**
 * Keeps a spectator's guess and shows it back to their own devices alone: nobody else in the
 * room hears that anything changed, and the game's other devices are sent nothing.
 */
export async function guessMessage(
	ctx: DurableObjectState,
	room: RoomState,
	memberId: string,
	message: Extract<ClientMessage, { type: 'guess' }>
): Promise<void> {
	const next = takeGuess(room, memberId, message);
	if (next === room) return;
	await ctx.storage.put('room', next);
	const view = JSON.stringify(playerView(next, memberId, presentMembers(ctx)));
	for (const socket of memberSockets(ctx, memberId)) sendText(socket, view);
}
