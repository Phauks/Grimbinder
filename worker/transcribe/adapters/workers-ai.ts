/**
 * Workers AI adapters for the transcriber port (src/lib/core/transcribe/transcriber.ts). Each
 * clip is sent as a 16 kHz WAV; nothing is kept by Cloudflare beyond the call
 * (developers.cloudflare.com/workers-ai/platform/data-usage/).
 */
import { base64 } from '../../../src/lib/core/codes/base64.ts';
import { MODEL_RATE, wavFile } from '../../../src/lib/core/transcribe/pcm.ts';
import {
	vocabularyPrompt,
	type Clip,
	type Heard,
	type Hints,
	type LineTranscriber
} from '../../../src/lib/core/transcribe/transcriber.ts';

/** Whisper large-v3 turbo (developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/). */
export class WhisperTurbo implements LineTranscriber {
	readonly model = 'workers-ai/whisper-large-v3-turbo';
	readonly #ai: Ai;

	constructor(ai: Ai) {
		this.#ai = ai;
	}

	async transcribe(clip: Clip, hints: Hints): Promise<Heard> {
		const prompt = vocabularyPrompt(hints);
		const out = await this.#ai.run('@cf/openai/whisper-large-v3-turbo', {
			audio: base64(clip.file ?? wavFile(clip.pcm, MODEL_RATE)),
			task: 'transcribe',
			language: hints.language ?? 'en',
			// The gate already cut out the silence; these keep Whisper from inventing words in a pause.
			condition_on_previous_text: false,
			no_speech_threshold: 0.6,
			...(prompt && { initial_prompt: prompt })
		});
		return { text: (out.text ?? '').trim() };
	}
}

/**
 * Deepgram Nova-3 over HTTP, one clip at a time (developers.cloudflare.com/workers-ai/models/nova-3/).
 * `mip_opt_out` keeps the audio out of Deepgram's model improvement programme.
 */
export class Nova3 implements LineTranscriber {
	readonly model = 'workers-ai/nova-3';
	readonly #ai: Ai;

	constructor(ai: Ai) {
		this.#ai = ai;
	}

	async transcribe(clip: Clip, hints: Hints): Promise<Heard> {
		const wav = wavFile(clip.pcm, MODEL_RATE);
		const out = (await this.#ai.run('@cf/deepgram/nova-3', {
			audio: { body: new Response(wav).body as ReadableStream, contentType: 'audio/wav' },
			language: hints.language ?? 'en',
			smart_format: true,
			punctuate: true,
			mip_opt_out: true,
			...(hints.vocabulary.length && { keyterm: hints.vocabulary.join(' ') })
		})) as { results?: { channels?: { alternatives?: { transcript?: string }[] }[] } };
		return { text: (out.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '').trim() };
	}
}
