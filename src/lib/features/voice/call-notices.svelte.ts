/** What the room tells everyone in the call that this device only shows, and what it says with no connection. */
import { discordLink } from '#lib/core/sync/call-link.ts';
import type { ChannelFace } from '#lib/core/sync/voice-channel.ts';
import type { StreamGame, StreamNews, StreamStatus } from '#lib/core/stream/stream-protocol.ts';
import type { VoiceMove } from '#lib/core/sync/room-voice-moves.ts';
import type { ModerationServerMessage } from '#lib/core/sync/room-voice-moderation.ts';
import type { VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import type { VoicePhase } from '#lib/core/sync/room-voice.ts';
import type { CallServersHere } from './call-servers.svelte.ts';
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import { CallReactions } from './call-reactions.svelte.ts';
import { CallChat } from './chat/call-chat.svelte.ts';
import { heardRecording, noRecording } from './recordings.ts';

export abstract class CallNotices extends CallChat {
	/** Who is in a group's voice channel, by speaker id: their profile's icon stands in for a camera. */
	people = $state.raw<Readonly<Record<string, ChannelFace>>>({});
	/** Where the call can run and runs now, and this person's own computer. */
	abstract readonly servers: CallServersHere;
	/** The room talks outside the app. */
	external = $state(false);
	/** The external call's link, on Discord (core/sync/call-link.ts), when it has one. */
	discord = $state<`https://${string}`>();
	/** This month's data is nearly used up (voice-limits.ts), so no phone's camera is on. */
	camerasOff = $state(false);
	/** Everyone's name, by speaker id. */
	names = $state<Record<string, string>>({});
	/** The colour each speaker picked for their name, when they picked one. */
	colours = $state<Record<string, string>>({});
	/** Each speaker's picture, where to load it, when they have one: shown while their camera is off. */
	pictures = $state<Record<string, string>>({});
	/** Each seated speaker's seat, as the room last said. */
	seats = $state<Record<string, string>>({});
	/** Who went where by day (the Storyteller's only), oldest first. */
	moves = $state<VoiceMove[]>([]);
	/** Recording (recordings.ts): like transcription, plus this device's listen key. */
	recording = $state(noRecording());
	/** The game's live stream; none on a server that can't. */
	stream = $state.raw<StreamStatus>();
	/** The game as its stream shows it, while this device streams it (features/twitch). */
	streamGame = $state.raw<StreamGame>();
	/** People whose camera picture shows mirrored (Mirror my camera), by speaker id. */
	mirrored = $state<string[]>([]);
	/** People whose connection is slow, yours too (signal bars by their name), by speaker id. */
	slow = $state.raw<readonly string[]>([]);

	/** The quick emoji people sent just now, on their faces and seats. */
	readonly reactions = new CallReactions();

	/** Sends a quick emoji: the room shows it to whoever sees this person now, this device too. */
	reactAloud(emoji: Reaction): void {
		this.sendChat({ type: 'voice-react', emoji });
	}

	move(room: string, member?: string): void {
		this.sendChat(member ? { type: 'voice-move', room, member } : { type: 'voice-move', room });
	}

	setPhase(phase: VoicePhase): void {
		this.sendChat({ type: 'voice-phase', phase });
	}

	/** Whether the room talks outside the app, and where. */
	protected outside(message: Extract<VoiceServerMessage, { type: 'voice-view' }>): void {
		this.external = message.external === true;
		// Checked again here: the button opens only Discord, whatever the server says.
		this.discord = discordLink(message.discord);
	}

	/** Takes `message` if it is one of these. */
	protected noticed(message: VoiceServerMessage | ModerationServerMessage | StreamNews): boolean {
		if (message.type === 'voice-history') this.moves = message.moves;
		else if (message.type === 'voice-recording') this.recording = heardRecording(message);
		else if (message.type === 'stream-status') this.stream = message;
		else if (message.type === 'stream-game') this.streamGame = message;
		else if (message.type === 'voice-mirrors') this.mirrored = message.speakers;
		else if (message.type === 'voice-servers') this.servers.receive(message);
		else if (message.type === 'voice-slows') this.slow = message.speakers;
		else if (message.type === 'voice-react') this.reactions.show(message.from, message.emoji);
		else return false;
		return true;
	}
}
