/**
 * Picks the transcriber adapters from the Worker's settings: `TRANSCRIBERS` is a comma list
 * (for the spike, several at once so each clip is heard by every model and compared). Previews
 * run the spike's two Workers AI models when it is unset; production runs none.
 */
import type { LineTranscriber } from '../../../src/lib/core/transcribe/transcriber.ts';
import { OpenAiCompatible } from './openai-compatible.ts';
import { Nova3, WhisperTurbo } from './workers-ai.ts';

export interface TranscribeEnv {
	AI?: Ai;
	/** Comma list, such as `workers-ai/whisper-large-v3-turbo,workers-ai/nova-3`. */
	TRANSCRIBERS?: string;
	/** "preview" on Previews (wrangler.jsonc). */
	ENVIRONMENT?: string;
	/** For `openai-compatible/<model>`: the server and its key. */
	TRANSCRIBE_URL?: string;
	TRANSCRIBE_KEY?: string;
}

/** The spike's models, on Previews only. */
const PREVIEW_TRANSCRIBERS = 'workers-ai/whisper-large-v3-turbo,workers-ai/nova-3';

function adapterOf(env: TranscribeEnv, id: string): LineTranscriber | undefined {
	if (id === 'workers-ai/whisper-large-v3-turbo') return env.AI && new WhisperTurbo(env.AI);
	if (id === 'workers-ai/nova-3') return env.AI && new Nova3(env.AI);
	const open = /^openai-compatible\/(.+)$/.exec(id);
	if (open && env.TRANSCRIBE_URL)
		return new OpenAiCompatible(env.TRANSCRIBE_URL, open[1], env.TRANSCRIBE_KEY);
	return undefined;
}

/** The adapters this Worker runs, first one first; none when transcription isn't set up. */
export function transcribersOf(env: TranscribeEnv): LineTranscriber[] {
	const preview = env.ENVIRONMENT === 'preview' ? PREVIEW_TRANSCRIBERS : '';
	return (env.TRANSCRIBERS ?? preview)
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean)
		.map((id) => adapterOf(env, id))
		.filter((adapter): adapter is LineTranscriber => adapter !== undefined);
}
