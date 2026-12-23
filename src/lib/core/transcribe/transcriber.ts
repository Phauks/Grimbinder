/**
 * Transcribing online games (spike, Trevor 2026-12-17: "port and seams for different models").
 * The room never names a model: it asks a transcriber through this port, and each model is an
 * adapter behind it (worker/transcribe/adapters/), picked by the Worker's `TRANSCRIBERS`
 * setting. Design: https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW
 */

/** One stretch of one person's speech, cut out of their microphone track by the speech gate. */
export interface Clip {
	/** The member id that owns the track: the line is theirs without any guessing. */
	speaker: string;
	/** Sample count at the clip's first sample, on the speaker's own 16 kHz clock. */
	start: number;
	/** 16 kHz mono, signed 16-bit. */
	pcm: Int16Array;
	/** Trial: the line as a finished audio file, sent as it is instead of `pcm`. */
	file?: Uint8Array;
}

/** What the room knows that helps a model spell the game's words. */
export interface Hints {
	/** A BCP-47 language, when the room knows it. */
	language?: string;
	/** Names a model should spell right: seat names, the script's characters. */
	vocabulary: readonly string[];
}

/** A model's answer for one clip. */
export interface Heard {
	text: string;
}

/**
 * A model that takes a finished clip (Whisper, Nova-3 over HTTP, any OpenAI-compatible server).
 * Streaming models (Flux, Kyutai) get a second port shape when the spike needs one.
 */
export interface LineTranscriber {
	/** Shown beside each line, e.g. `workers-ai/whisper-large-v3-turbo`. */
	readonly model: string;
	transcribe(clip: Clip, hints: Hints): Promise<Heard>;
}

/** A line of the transcript, as the room sends it to each of its readers. */
export interface TranscriptLine {
	id: string;
	speaker: string;
	text: string;
	model: string;
	/** When the speech started and ended (ms since 1970, the Transcriber's clock). */
	startedAt: number;
	endedAt: number;
	/** When the text came back from the model. */
	heardAt: number;
}

/** The most vocabulary words a room passes on, and the longest word. */
export const MAX_VOCABULARY = 120;
export const MAX_WORD = 40;

/** The Storyteller's vocabulary, cleaned: trimmed, de-duplicated, capped. */
export function cleanVocabulary(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	for (const word of raw) {
		if (typeof word !== 'string') continue;
		const clean = word.replace(/\s+/g, ' ').trim();
		if (clean && clean.length <= MAX_WORD) seen.add(clean);
		if (seen.size >= MAX_VOCABULARY) break;
	}
	return [...seen];
}

/**
 * A prompt that leans a model towards the game's spellings without putting words in anyone's
 * mouth: a plain list, as Whisper's `initial_prompt` takes it.
 */
export function vocabularyPrompt(hints: Hints): string | undefined {
	return hints.vocabulary.length ? `Names: ${hints.vocabulary.join(', ')}.` : undefined;
}
