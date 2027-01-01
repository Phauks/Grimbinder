/**
 * The Features page's sample call: the demo game's players talking, with no room, connection,
 * microphone or camera behind it. It is the app's own call (VoiceCall) over a socket that
 * answers as a room would, so every screen that shows a call shows this one.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room.ts';
import type { VoiceClientMessage, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import {
	newVoiceState,
	STORYTELLER,
	TOWN,
	voiceView,
	type MediaKind
} from '#lib/core/sync/room-voice.ts';
import { PRIVATE } from '#lib/core/sync/room-chat.ts';
import type { Written } from '#lib/features/voice/captions/voice-listener.ts';
import {
	VoiceCall,
	type RemoteMedia,
	type VoiceSocket
} from '#lib/features/voice/voice-call.svelte.ts';
import { MINUTE } from './sample-people.ts';

/** Someone at the demo table. */
export interface SampleSeat {
	id: SeatId;
	name: string;
}

/** What the table says, over and over: a seat by its place, from 0, and their words. */
const SAID: readonly (readonly [seat: number, text: string])[] = [
	[0, 'I nominated Fay because that story changed overnight.'],
	[5, 'It did not change. I told you half of it, that is all.'],
	[2, 'Half a story is how every bad day starts.'],
	[7, 'Can we hear from someone who has not spoken yet?'],
	[4, 'Fine. I think we vote now and sleep better for it.']
];
/** How long each one talks, and the quiet between them. */
const TALKS_MS = 3200;
const QUIET_MS = 700;

const TYPED: readonly (readonly [seat: number, text: string])[] = [
	[2, 'My sound dropped for a second. What did Ana say?'],
	[0, 'That Fay has a new story today.'],
	[6, 'I am typing because my neighbors are asleep.']
];

/** One player's private chat with the Storyteller, last night. */
const ASKED: readonly (readonly [who: 'player' | 'storyteller', text: string])[] = [
	['player', 'I choose Gus and Hal tonight.'],
	['storyteller', 'No'],
	['player', 'Is that all for me?']
];
/** Whose chat it is: a seat by its place, from 0. */
const ASKER = 2;

const speakerOf = (seat: SampleSeat): string => `sample-${seat.id}`;

/** A room's side of the call, on this device alone. */
class SampleSocket implements VoiceSocket {
	#tell: ((message: VoiceServerMessage) => void) | undefined;
	readonly #seats: readonly SampleSeat[];
	#made = 0;
	/** Whether your own voice may be captioned. */
	#me = false;

	constructor(seats: readonly SampleSeat[]) {
		this.#seats = seats;
	}

	listenForVoice: VoiceSocket['listenForVoice'] = ({ receive }) => {
		this.#tell = (message) => receive(message as unknown as ServerMessage);
		// Once the call is made: it isn't yet, as it starts listening.
		queueMicrotask(() => this.#start());
		return () => (this.#tell = undefined);
	};

	/** Passes on what a room would: words typed, and whether your voice may be captioned. */
	send = (raw: ClientMessage): boolean => {
		const message = raw as unknown as VoiceClientMessage;
		if (message.type === 'voice-chat')
			this.#type(STORYTELLER, message.text, Date.now(), message.replyTo, message.to);
		if (message.type === 'voice-chat-react')
			this.#tell?.({ ...message, from: STORYTELLER } as VoiceServerMessage);
		if (message.type === 'voice-transcribe-me') this.#caption(message.on);
		return true;
	};

	/** The seat at `place`, going round again where the table is smaller. */
	#speaker(place: number): string | undefined {
		const seat = this.#seats[place % this.#seats.length];
		return seat && speakerOf(seat);
	}

	#start(): void {
		const members = this.#seats.map((seat, at) => ({
			memberId: speakerOf(seat),
			seated: true,
			seat: at,
			seatId: seat.id
		}));
		const hand = this.#speaker(3);
		this.#tell?.({
			type: 'voice-view',
			on: true,
			view: voiceView(newVoiceState(), members, STORYTELLER),
			names: Object.fromEntries(this.#seats.map((seat) => [speakerOf(seat), seat.name])),
			seats: Object.fromEntries(this.#seats.map((seat) => [speakerOf(seat), seat.id])),
			you: STORYTELLER,
			chat: true,
			privateTo: this.#seats.map(speakerOf),
			...(hand ? { hands: [hand] } : {})
		});
		// Whose sound dropped, in what is typed below.
		const slow = this.#speaker(TYPED[0][0]);
		if (slow) this.#tell?.({ type: 'voice-slows', speakers: [slow] });
		this.#caption(this.#me);
		TYPED.forEach(([place, text], at) => {
			const from = this.#speaker(place);
			if (from) this.#type(from, text, Date.now() - (TYPED.length - at) * MINUTE);
		});
		const asker = this.#speaker(ASKER);
		if (asker)
			ASKED.forEach(([who, text], at) => {
				const [from, to] = who === 'player' ? [asker, STORYTELLER] : [STORYTELLER, asker];
				this.#type(from, text, Date.now() - (ASKED.length - at) * MINUTE, undefined, to);
			});
		this.#tell?.({ type: 'voice-joined' });
	}

	/** `text` typed in Town, or privately to `to` alone. */
	#type(from: string, text: string, at: number, replyTo?: string, to?: string): void {
		const id = `sample-said-${++this.#made}`;
		const scope = to ? { scope: PRIVATE, to } : { scope: TOWN };
		const message = { id, from, text, at, ...scope, ...(replyTo ? { replyTo } : {}) };
		this.#tell?.({ type: 'voice-chat', message });
	}

	#caption(me: boolean): void {
		this.#me = me;
		const speakers = this.#seats.map(speakerOf);
		this.#tell?.({ type: 'voice-transcribing', kept: false, me, speakers });
	}

	/** Line `turn` of the table's talk, as this device's captions would write it. */
	said(turn: number): Written | undefined {
		const [place, text] = SAID[turn % SAID.length];
		const speaker = this.#speaker(place);
		if (!speaker) return undefined;
		const startedAt = Date.now();
		return {
			id: `sample-line-${turn}`,
			speaker,
			text,
			startedAt,
			endedAt: startedAt + TALKS_MS,
			heardAt: startedAt
		};
	}
}

export class SampleCall extends VoiceCall {
	readonly #media: readonly RemoteMedia[];
	#timer: ReturnType<typeof setTimeout> | undefined;

	constructor(seats: readonly SampleSeat[]) {
		const socket = new SampleSocket(seats);
		super(socket, 'host');
		// Voices with no sound: a face shows for each, and its light comes from here.
		this.#media = seats.map((seat) => ({
			mid: seat.id,
			speaker: speakerOf(seat),
			kind: 'audio',
			stream: new MediaStream()
		}));
		this.camera = true;
		this.muted = { audio: false, video: true };
		const talk = (turn: number) => {
			const line = socket.said(turn);
			if (line) this.captions.wrote(line);
			this.speaking = line ? [line.speaker] : [];
			this.#timer = setTimeout(() => {
				this.speaking = [];
				this.#timer = setTimeout(() => talk(turn + 1), QUIET_MS);
			}, TALKS_MS);
		};
		// Someone is already talking as it opens, so the captions are never empty.
		queueMicrotask(() => talk(0));
	}

	override get remote(): readonly RemoteMedia[] {
		return this.#media;
	}

	/** On or off as shown: there is no microphone or camera to open. */
	override mute(kind: MediaKind, muted: boolean): void {
		this.muted = { ...this.muted, [kind]: muted };
	}

	override async join(): Promise<void> {}
	override leave(): void {}

	override stop(): void {
		clearTimeout(this.#timer);
		super.stop();
	}
}
