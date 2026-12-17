/**
 * Transcription routes (spike): where the Realtime SFU streams each microphone, and, on beta
 * Previews only, spoken test lines for the scripted test game.
 */
import type { TranscribeRoomEnv } from '../room-transcribe.ts';

export interface TranscribeRoutesEnv extends TranscribeRoomEnv {
	/** "on" only on Previews: the test game's voices (Aura text to speech). */
	SPIKE_VOICES?: string;
	VOICE_LINES?: RateLimit;
}

const STREAM = /^\/api\/transcribe\/([0-9a-f]{64})\/[0-9a-f]{64}$/;
const VOICES = new Set([
	'angus',
	'asteria',
	'arcas',
	'orion',
	'orpheus',
	'athena',
	'luna',
	'zeus',
	'perseus',
	'helios',
	'hera',
	'stella'
]);

export async function handleTranscribe(
	request: Request,
	env: TranscribeRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const stream = STREAM.exec(url.pathname);
	if (stream) {
		if (!env.ROOM_TRANSCRIBERS) return new Response('Not found', { status: 404 });
		const transcriber = env.ROOM_TRANSCRIBERS.get(env.ROOM_TRANSCRIBERS.idFromName(stream[1]));
		return transcriber.fetch(request);
	}
	if (url.pathname === '/api/spikes/voice-line') return voiceLine(request, env);
	return undefined;
}

/**
 * One spoken line for the test game, as 24 kHz 16-bit WAV. The text goes in the body, never the
 * address (worker logs keep query strings).
 */
async function voiceLine(request: Request, env: TranscribeRoutesEnv): Promise<Response> {
	if (env.SPIKE_VOICES !== 'on' || !env.AI || !env.VOICE_LINES || request.method !== 'POST')
		return new Response('Not found', { status: 404 });
	const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (!(await env.VOICE_LINES.limit({ key: ip })).success)
		return new Response('Too many lines', { status: 429 });
	const body = (await request.json().catch(() => ({}))) as { text?: unknown; voice?: unknown };
	if (typeof body.text !== 'string' || !body.text || body.text.length > 300)
		return new Response('Bad line', { status: 400 });
	const voice = typeof body.voice === 'string' && VOICES.has(body.voice) ? body.voice : 'luna';
	const audio = (await env.AI.run(
		'@cf/deepgram/aura-1',
		{
			text: body.text,
			speaker: voice as 'luna',
			encoding: 'linear16',
			container: 'wav',
			sample_rate: 24000
		},
		{ returnRawResponse: true }
	)) as unknown as Response;
	return new Response(audio.body, {
		status: audio.status,
		headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' }
	});
}
