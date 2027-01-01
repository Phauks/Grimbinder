/**
 * The sockets of a room's devices that are in its voice (room-voice.ts), and what they are all
 * told of each other: whose picture to show mirrored, and whose connection is slow.
 */
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { avoids, coStoryteller, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { sendText, type Attachment } from './room-sockets.ts';
import { rosterOf } from './room-voice-roster.ts';
import type { SfuState } from './room-voice-sync.ts';

export type Speaking = Extract<Attachment, { role: 'host' } | { role: 'player' }>;

export const speakerOf = (who: Speaking): string =>
	who.role !== 'host' ? who.memberId : who.co ? coStoryteller(who.id) : STORYTELLER;

export function send(ws: WebSocket, message: VoiceServerMessage): void {
	sendText(ws, JSON.stringify(message));
}

/** The sockets that asked for voice, with their speaker ids. */
export function voiceSockets(ctx: DurableObjectState): { ws: WebSocket; speaker: string }[] {
	const found: { ws: WebSocket; speaker: string }[] = [];
	for (const ws of ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if ((who?.role === 'host' || who?.role === 'player') && who.voice) {
			found.push({ ws, speaker: speakerOf(who) });
		}
	}
	return found;
}

export function toSpeaker(
	ctx: DurableObjectState,
	speaker: string,
	message: VoiceServerMessage
): void {
	for (const socket of voiceSockets(ctx)) if (socket.speaker === speaker) send(socket.ws, message);
}

/** Tells every voice socket, or just `ws`, of those `speakers` its person may meet (`avoids`). */
export function tellOf(
	ctx: DurableObjectState,
	room: RoomState,
	type: 'voice-mirrors' | 'voice-slows',
	speakers: readonly string[],
	ws?: WebSocket
): void {
	const roster = rosterOf(room);
	for (const socket of voiceSockets(ctx)) {
		if (ws && socket.ws !== ws) continue;
		const met = speakers.filter((id) => !avoids(roster, socket.speaker, id));
		send(socket.ws, { type, speakers: met });
	}
}

/** Tells every voice socket, or just `ws`, whose camera pictures to show mirrored. */
export function tellMirrors(
	ctx: DurableObjectState,
	room: RoomState,
	state: SfuState,
	ws?: WebSocket
): void {
	tellOf(ctx, room, 'voice-mirrors', Object.keys(state.mirrored ?? {}), ws);
}

/** Tells every voice socket, or just `ws`, whose connection is slow. */
export function tellSlow(
	ctx: DurableObjectState,
	room: RoomState,
	{ pubs }: Pick<SfuState, 'pubs'>,
	ws?: WebSocket
): void {
	const slow = Object.keys(pubs).filter((id) => pubs[id]?.slow);
	tellOf(ctx, room, 'voice-slows', slow, ws);
}
