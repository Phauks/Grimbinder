/**
 * Captions in this device's call (core/transcribe/transcribe-rules.ts): whose voices others may
 * caption, and the lines this device heard and said, which it writes itself
 * (captions/voice-listener.ts).
 */
import type { VoiceClientMessage, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import type { TranscriptLine } from '#lib/core/transcribe/transcript.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { captionsModel, runtimeUrl } from './captions/captions-model.svelte.ts';
import { VoiceListener, type Voice, type Written } from './captions/voice-listener.ts';
import { keepTranscript, keepingTranscript } from './kept-transcripts.ts';

/** The most lines a device keeps while open. */
const LINES_KEPT = 500;

type State = Omit<Extract<VoiceServerMessage, { type: 'voice-transcribing' }>, 'type'>;

export class CallCaptions {
	/** What the room last said: `speakers` are the people who let their voice be captioned. */
	state = $state.raw<State>({
		kept: false,
		me: false,
		speakers: []
	});
	/**
	 * The lines this device heard live, oldest first; on this device only, while it's open, and
	 * after the game when the Storyteller keeps them (kept-transcripts.ts).
	 */
	lines = $state.raw<TranscriptLine[]>([]);
	#talking = $state.raw<readonly string[]>([]);

	/** Hears each line as it comes, for the Transcript (game-call.svelte.ts). */
	onLine: ((line: TranscriptLine) => void) | undefined;

	readonly #send: (message: VoiceClientMessage) => void;
	/** The room's code, which stands for the game in kept lines; none outside a room. */
	readonly #code: string | undefined;
	/** The call these are of: who is in it, and who this device's owner is. */
	readonly #call: { readonly names: Readonly<Record<string, string>>; readonly you?: string };
	/** Writes the lines, while this device's owner reads them (follow-captions.svelte.ts). */
	#listener: VoiceListener | undefined;

	constructor(
		send: (message: VoiceClientMessage) => void,
		code: string | undefined,
		call: { readonly names: Readonly<Record<string, string>>; readonly you?: string }
	) {
		this.#send = send;
		this.#code = code;
		this.#call = call;
	}

	/** Whose words are on their way here, for dots until the line comes. */
	get talking(): string[] {
		return this.#talking.filter((id) => this.#writes(id));
	}

	/** Its owner's own words, and those of someone who agrees to be captioned. */
	#writes(speaker: string): boolean {
		return speaker === this.#call.you || this.state.speakers.includes(speaker);
	}

	/** Lets this device's own voice be captioned, or stops it, where the room has it otherwise. */
	captionMe(on: boolean): void {
		if (this.state.me !== on) this.#send({ type: 'voice-transcribe-me', on });
	}

	/** Starts writing down what this device is given to `hear`. */
	start(): void {
		this.#listener = new VoiceListener(runtimeUrl, {
			line: (line) => this.wrote(line),
			talking: (speakers) => (this.#talking = speakers),
			failed: (why) => captionsModel.broke(why)
		});
	}

	stop(): void {
		this.#listener?.stop();
		this.#listener = undefined;
		this.#talking = [];
	}

	/** Listens to just these voices from now on. */
	hear(voices: readonly Voice[]): void {
		void this.#listener?.hear(voices);
	}

	/** The people's and the game's names, to spell right. */
	spell(names: string[]): void {
		this.#listener?.names(names);
	}

	/**
	 * A line this device wrote: its owner's own, or of someone who hasn't taken their agreement
	 * back meanwhile.
	 */
	wrote({ text = t('voice.captions.missed'), ...said }: Written): void {
		const { speaker } = said;
		if (!this.#writes(speaker)) return;
		const line = { ...said, text };
		this.lines = [...this.lines, line].slice(-LINES_KEPT);
		this.onLine?.(line);
		if (this.state.kept && this.#code) keepTranscript(this.#code, [line], this.#call.names);
	}

	/** The Storyteller's choice, on no screen yet: devices keep their lines after the game. */
	keep(on: boolean): void {
		this.#send({ type: 'voice-transcribe-keep', on });
	}

	receive({ kept, me, speakers }: State): void {
		// Keeps this game's lines on this device after the game, or forgets them.
		if (this.#code && !(kept && this.state.kept))
			this.lines = keepingTranscript(this.#code, kept, this.lines, this.#call.names);
		this.state = { kept, me, speakers };
	}
}
