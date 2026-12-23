/**
 * Captions in this device's call (core/transcribe/transcribe-rules.ts): whether it reads them and
 * whether its owner's own voice may be captioned, each their own choice, and the lines it heard.
 */
import type { VoiceClientMessage, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import type { TranscriptLine } from '#lib/core/transcribe/transcriber.ts';
import { keepTranscript, keepingTranscript } from './kept-transcripts.ts';

/** The most lines a device keeps while open. */
const LINES_KEPT = 500;

type State = Omit<Extract<VoiceServerMessage, { type: 'voice-transcribing' }>, 'type'>;

export class CallCaptions {
	/** What the room last said: `speakers` are the people who let their voice be captioned. */
	state = $state.raw<State>({
		available: false,
		reading: false,
		kept: false,
		me: false,
		speakers: []
	});
	/**
	 * The lines this device heard live, oldest first; on this device only, while it's open, and
	 * after the game when the Storyteller keeps them (kept-transcripts.ts).
	 */
	lines = $state.raw<TranscriptLine[]>([]);

	/** Hears each line as it comes, for the Transcript (game-call.svelte.ts). */
	onLine: ((line: TranscriptLine) => void) | undefined;

	readonly #send: (message: VoiceClientMessage) => void;
	/** The room's code, which stands for the game in kept lines; none outside a room. */
	readonly #code: string | undefined;
	readonly #names: () => Readonly<Record<string, string>>;

	constructor(
		send: (message: VoiceClientMessage) => void,
		code: string | undefined,
		names: () => Readonly<Record<string, string>>
	) {
		this.#send = send;
		this.#code = code;
		this.#names = names;
	}

	/** Tells the room this device's choices, where they differ from what it has. */
	follow({ read, me }: { read: boolean; me: boolean }): void {
		if (!this.state.available) return;
		if (this.state.reading !== read) this.read(read);
		if (this.state.me !== me) this.captionMe(me);
	}

	read(on: boolean): void {
		this.#send({ type: 'voice-captions', on });
	}

	/** Lets this device's own voice be captioned, or stops it. */
	captionMe(on: boolean): void {
		this.#send({ type: 'voice-transcribe-me', on });
	}

	/** The Storyteller's app: the game's names, for the models to spell right. */
	spell(words: string[]): void {
		this.#send({ type: 'voice-caption-words', words });
	}

	/** The Storyteller's choice, on no screen yet: devices keep their lines after the game. */
	keep(on: boolean): void {
		this.#send({ type: 'voice-transcribe-keep', on });
	}

	receive(
		message: Extract<VoiceServerMessage, { type: 'voice-transcribing' | 'voice-transcript' }>
	): void {
		if (message.type === 'voice-transcript') {
			this.lines = [...this.lines, message.line].slice(-LINES_KEPT);
			this.onLine?.(message.line);
			if (this.state.kept && this.#code) keepTranscript(this.#code, [message.line], this.#names());
			return;
		}
		const { available, reading, kept, me, speakers } = message;
		// Keeps this game's lines on this device after the game, or forgets them.
		if (this.#code && !(kept && this.state.kept))
			this.lines = keepingTranscript(this.#code, kept, this.lines, this.#names());
		this.state = { available, reading, kept, me, speakers };
	}
}
