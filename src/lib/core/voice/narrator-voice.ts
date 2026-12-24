/**
 * The narrator's own voice (Trevor, 2026-12-17: "best default voice is Bella"; 2026-12-23: made
 * when needed, on our own Cloudflare): what the app and the server agree on, and how a line is
 * cut into phrases with pauses between them. Each phrase is made once and kept, so "open your
 * eyes." is one recording for every character of every game, and a pause can change without
 * making anything again.
 */

/** Where the app asks for a phrase: a POST, so its words never reach an address or a log. */
export const NARRATOR_VOICE_PATH = '/api/narrator-voice';

/** The longest phrase the server makes. */
export const PHRASE_MAX = 300;

/** The voices the server speaks, and Kokoro's name for each. */
export const NARRATOR_VOICES = { bella: 'af_bella' } as const;
export type NarratorVoiceId = keyof typeof NARRATOR_VOICES;
export const DEFAULT_NARRATOR_VOICE: NarratorVoiceId = 'bella';

export const isNarratorVoice = (value: unknown): value is NarratorVoiceId =>
	typeof value === 'string' && Object.hasOwn(NARRATOR_VOICES, value);

/** What the app asks for. */
export interface PhraseRequest {
	voice: NarratorVoiceId;
	text: string;
}

/** One pause a game changes on its own: after the `phrase`th phrase of `line` (1 is the first). */
export interface OwnPause {
	readonly line: string;
	readonly phrase: number;
	readonly seconds: number;
}

/** How a night is paced, in seconds (a game's `narrator` part): the silence after each phrase. */
export interface Cadence {
	readonly comma: number;
	readonly colon: number;
	readonly sentence: number;
	readonly line: number;
	/** The time a character's players get to act. */
	readonly act: number;
	readonly pauses?: readonly OwnPause[];
}

/**
 * How a game that says nothing is read (Trevor, 2026-12-17: "night falls, everyone close your
 * eyes needs a longer pause between the comma"), as on the samples page he heard.
 */
export const CADENCE = { comma: 0.6, colon: 0.5, sentence: 1, line: 2, act: 20 } as const;

export interface Phrase {
	text: string;
	/** Seconds of silence after it. */
	pause: number;
}

/** What ends a phrase: a mark with a space after it, so "1,000" and "7:30" stay whole. */
const BREAK = /(?<=[,;:.!?]["')\]”’]*)\s+/;

function pauseAfter(text: string, cadence: Cadence): number {
	const mark = text.replace(/["')\]”’]+$/, '').at(-1);
	if (mark === ',') return cadence.comma;
	if (mark === ':' || mark === ';') return cadence.colon;
	return cadence.sentence;
}

/** A line as it is read: how it was spaced or broken doesn't matter. */
export const lineAsRead = (line: string): string => line.replace(/\s+/g, ' ').trim();

/**
 * A line's phrases in order, each with the pause after it: its own, else the usual one for how
 * it ends. The last one ends the line.
 */
export function phrasesOf(line: string, cadence: Cadence = CADENCE): Phrase[] {
	const read = lineAsRead(line);
	const own = cadence.pauses?.filter((p) => lineAsRead(p.line) === read) ?? [];
	const texts = read
		.split(BREAK)
		// A piece of only marks says nothing.
		.filter((text) => /[\p{L}\p{N}]/u.test(text));
	return texts.map((text, at) => ({
		text,
		pause:
			own.find((p) => p.phrase === at + 1)?.seconds ??
			(at === texts.length - 1 ? cadence.line : pauseAfter(text, cadence))
	}));
}
