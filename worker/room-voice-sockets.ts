/**
 * The sockets of a room's devices that are in its voice (room-voice.ts), and what they are all
 * told of each other: whose picture to show mirrored, and whose connection is slow.
 */
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { sendText, type Attachment } from './room-sockets.ts';
import type { SfuState } from './room-voice-sync.ts';

export type Speaking = Extract<Attachment, { role: 'host' } | { role: 'player' }>;

export const speakerOf = (who: Speaking) => (who.role === 'host' ? STORYTELLER : who.memberId);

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

/** Tells every voice socket, or just `ws`, whose camera pictures to show mirrored. */
export function tellMirrors(ctx: DurableObjectState, state: SfuState, ws?: WebSocket): void {
	const message: VoiceServerMessage = {
		type: 'voice-mirrors',
		speakers: Object.keys(state.mirrored ?? {})
	};
	if (ws) return send(ws, message);
	for (const socket of voiceSockets(ctx)) send(socket.ws, message);
}

/** Tells every voice socket, or just `ws`, whose connection is slow. */
export function tellSlow(
	ctx: DurableObjectState,
	{ pubs }: Pick<SfuState, 'pubs'>,
	ws?: WebSocket
): void {
	const speakers = Object.keys(pubs).filter((id) => pubs[id]?.slow);
	const message: VoiceServerMessage = { type: 'voice-slows', speakers };
	if (ws) return send(ws, message);
	for (const socket of voiceSockets(ctx)) send(socket.ws, message);
}
