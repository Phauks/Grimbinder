/**
 * Any server that speaks OpenAI's `/v1/audio/transcriptions` (faster-whisper, vLLM, a Hugging
 * Face endpoint running Parakeet behind a shim): the seam for models Workers AI doesn't host.
 * Not used in the spike (Trevor 2026-12-17: Workers AI models only); kept to show the port fits.
 */
import { MODEL_RATE, wavFile } from '../../../src/lib/core/transcribe/pcm.ts';
import {
	vocabularyPrompt,
	type Clip,
	type Heard,
	type Hints,
	type LineTranscriber
} from '../../../src/lib/core/transcribe/transcriber.ts';

export class OpenAiCompatible implements LineTranscriber {
	readonly model: string;
	readonly #url: string;
	readonly #key: string | undefined;
	readonly #name: string;

	/** `url` is the server's base, such as https://example.endpoints.huggingface.cloud. */
	constructor(url: string, name: string, key?: string) {
		this.#url = url.replace(/\/+$/, '');
		this.#name = name;
		this.#key = key;
		this.model = `openai-compatible/${name}`;
	}

	async transcribe(clip: Clip, hints: Hints): Promise<Heard> {
		const form = new FormData();
		form.append(
			'file',
			new Blob([wavFile(clip.pcm, MODEL_RATE)], { type: 'audio/wav' }),
			'clip.wav'
		);
		form.append('model', this.#name);
		form.append('language', hints.language ?? 'en');
		const prompt = vocabularyPrompt(hints);
		if (prompt) form.append('prompt', prompt);
		const response = await fetch(`${this.#url}/v1/audio/transcriptions`, {
			method: 'POST',
			headers: this.#key ? { Authorization: `Bearer ${this.#key}` } : {},
			body: form
		});
		if (!response.ok) throw new Error(`${this.model}: ${response.status}`);
		const json = (await response.json()) as { text?: string };
		return { text: (json.text ?? '').trim() };
	}
}
