/**
 * Picks the transcriber adapters from the Worker's settings: `TRANSCRIBERS` is a comma list
 * (several at once and each clip is heard by every model, to compare them on the test page). When
 * it is unset, captions use Whisper wherever the Worker has the `AI` binding: the most accurate
 * and the cheapest we measured (https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW). Production
 * has no such binding, so no captions.
 */
import type { LineTranscriber } from '../../../src/lib/core/transcribe/transcriber.ts';
import { OpenAiCompatible } from './openai-compatible.ts';
import { Nova3, WhisperTurbo } from './workers-ai.ts';

export interface TranscribeEnv {
	AI?: Ai;
	/** Comma list, such as `workers-ai/whisper-large-v3-turbo,workers-ai/nova-3`. */
	TRANSCRIBERS?: string;
	/** For `openai-compatible/<model>`: the server and its key. */
	TRANSCRIBE_URL?: string;
	TRANSCRIBE_KEY?: string;
}

const DEFAULT_TRANSCRIBER = 'workers-ai/whisper-large-v3-turbo';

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
	return (env.TRANSCRIBERS ?? DEFAULT_TRANSCRIBER)
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean)
		.map((id) => adapterOf(env, id))
		.filter((adapter): adapter is LineTranscriber => adapter !== undefined);
}
