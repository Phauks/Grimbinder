/**
 * The finished grimoire the Storyteller shares with the room's phones (Share grim, plan R5):
 * kept until its game runs again or another starts. Kept apart from room.ts so each stays a
 * readable size.
 */
import {
	canReveal,
	isSharedGrimoire,
	type ClientMessage,
	type RevealView,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { sendText, type Attachment } from './room-sockets.ts';

function toTable(ctx: DurableObjectState, message: unknown): void {
	const text = JSON.stringify(message);
	for (const socket of ctx.getWebSockets()) {
		const to = socket.deserializeAttachment() as Attachment | null;
		if (to?.role === 'player' || to?.role === 'town') sendText(socket, text);
	}
}

/** The Storyteller shares the finished grimoire, or takes it back. */
export async function revealMessage(
	ctx: DurableObjectState,
	room: RoomState,
	message: Extract<ClientMessage, { type: 'reveal' | 'unreveal' }>
): Promise<void> {
	if (message.type === 'reveal') {
		if (!canReveal(room, message.gameId) || !isSharedGrimoire(message.grimoire)) return;
		const view: RevealView = {
			type: 'reveal',
			gameId: message.gameId,
			grimoire: message.grimoire
		};
		await ctx.storage.put('reveal', view);
		return toTable(ctx, view);
	}
	const reveal = await ctx.storage.get<RevealView>('reveal');
	if (typeof message.gameId !== 'string' || reveal?.gameId !== message.gameId) return;
	await ctx.storage.delete('reveal');
	toTable(ctx, { type: 'unreveal', gameId: message.gameId });
}

/** The shared finished grimoire goes once its game runs again or another one starts. */
export async function dropReveal(ctx: DurableObjectState, room: RoomState): Promise<void> {
	const reveal = await ctx.storage.get<RevealView>('reveal');
	if (reveal && !canReveal(room, reveal.gameId)) await ctx.storage.delete('reveal');
}
