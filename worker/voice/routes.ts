/**
 * The narrator's voice (./service.ts), as the app asks for it: one phrase, in the body. The
 * voice Worker makes and keeps it; this route only limits how fast one address may ask.
 */
import { NARRATOR_VOICE_PATH } from '../../src/lib/core/voice/narrator-voice.ts';
import { clientAddress, text } from '../http.ts';
import { allowed, type LimitsEnv } from '../rate-limits.ts';

export interface VoiceRoutesEnv extends LimitsEnv {
	/** The voice Worker, `the-midnight-saloon-voice`. */
	VOICE?: Fetcher;
	NARRATOR_LINES?: RateLimit;
}

/** Longer than any phrase the server makes. */
const BODY_MAX = 4_000;

export async function handleNarratorVoice(
	request: Request,
	env: VoiceRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== NARRATOR_VOICE_PATH) return undefined;
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!env.VOICE || !env.NARRATOR_LINES) return text('Not available', 503);
	if (!(await allowed(env, env.NARRATOR_LINES, clientAddress(request))))
		return text('Slow down', 429);
	const body = await request.text();
	if (body.length > BODY_MAX) return text('Bad phrase', 400);
	try {
		return await env.VOICE.fetch('https://voice/line', { method: 'POST', body });
	} catch {
		// Not deployed or not running: the app reads the night in the device's own voice.
		return text('Not available', 503);
	}
}
