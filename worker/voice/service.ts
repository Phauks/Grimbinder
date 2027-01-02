/**
 * The voice Worker, `the-midnight-saloon-voice` (wrangler.voice.jsonc): turns one phrase of the app's
 * narrator into Bella's voice (Trevor, 2026-12-23: "generate when needed", on our own
 * Cloudflare). A phrase asked for the first time is made in a container (./container) and kept
 * in R2, so everyone after that gets the recording. A Worker of its own, so building the
 * container's image never holds up a deploy of the app.
 *
 * It has no public address: the app's Worker reaches it through the `VOICE` service binding and
 * keeps the route and the limit per address itself (./routes.ts).
 */
import { DurableObject } from 'cloudflare:workers';
import {
	isNarratorVoice,
	NARRATOR_VOICES,
	PHRASE_MAX,
	type PhraseRequest
} from '../../src/lib/core/voice/narrator-voice.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import { text } from '../http.ts';

export interface VoiceEnv {
	/** Every phrase made, by the hash of its words; each is deleted after 90 days. */
	LINES: R2Bucket;
	VOICE_MAKER: DurableObjectNamespace<VoiceMaker>;
}

/** A little slower than Kokoro's own pace, as on the samples Trevor picked Bella from. */
const SPEED = 0.95;

/**
 * New characters of text a day, for everyone together: about 25 times all of Ultimate
 * Werewolf's lines, and under an hour of the container's time, so nobody can run up a bill.
 * Phrases already kept don't count.
 */
export const DAILY_CHARACTERS = 200_000;

const PORT = 8080;
/** How long the container stays awake after its last phrase: a game asks for them together. */
const AWAKE_MS = 2 * 60_000;
/** A container that has not started by then is given up on. */
const START_TRIES = 150;
const START_WAIT_MS = 200;
const MAKE_TIMEOUT_MS = 60_000;

/** The recording, or why there is none: the day's limit is reached, or the container failed. */
type Made = ArrayBuffer | 'full' | 'failed';

/** The one place phrases are made, so each is made once and the day's count is one number. */
export class VoiceMaker extends DurableObject<VoiceEnv> {
	#starting: Promise<void> | undefined;
	#making = new Map<string, Promise<Made>>();

	constructor(ctx: DurableObjectState, env: VoiceEnv) {
		super(ctx, env);
		const container = ctx.container;
		// A restarted object has to say again how long its container stays awake.
		if (container?.running)
			void ctx.blockConcurrencyWhile(() => container.setInactivityTimeout(AWAKE_MS));
	}

	/** The phrase as an MP3, kept under `key`. */
	async make(key: string, ask: PhraseRequest): Promise<Made> {
		let made = this.#making.get(key);
		if (!made) {
			made = this.#makeOnce(key, ask).finally(() => this.#making.delete(key));
			this.#making.set(key, made);
		}
		return made;
	}

	async #makeOnce(key: string, ask: PhraseRequest): Promise<Made> {
		// Made between the caller's look and this turn: two games may ask a moment apart.
		const kept = await this.env.LINES.get(key);
		if (kept) return kept.arrayBuffer();
		const day = new Date().toISOString().slice(0, 10);
		const spent = this.ctx.storage.kv.get<{ day: string; characters: number }>('spent');
		const characters = (spent?.day === day ? spent.characters : 0) + ask.text.length;
		if (characters > DAILY_CHARACTERS) return 'full';
		this.ctx.storage.kv.put('spent', { day, characters });
		try {
			const audio = await this.speak(ask);
			await this.env.LINES.put(key, audio, { httpMetadata: { contentType: 'audio/mpeg' } });
			return audio;
		} catch (error) {
			// Never the words: these logs are kept.
			console.error('Phrase not made:', error instanceof Error ? error.message : 'unknown');
			return 'failed';
		}
	}

	/** Asks the container, starting it when it sleeps. The server tests replace this. */
	protected async speak({ voice, text }: PhraseRequest): Promise<ArrayBuffer> {
		this.#starting ??= this.#start().finally(() => (this.#starting = undefined));
		await this.#starting;
		const answer = await this.ctx.container!.getTcpPort(PORT).fetch('http://voice/line', {
			method: 'POST',
			body: JSON.stringify({ voice: NARRATOR_VOICES[voice], text, speed: SPEED }),
			signal: AbortSignal.timeout(MAKE_TIMEOUT_MS)
		});
		if (!answer.ok) throw new Error(`The container answered ${answer.status}`);
		return answer.arrayBuffer();
	}

	/** Its port opens once the model is loaded (container/server.py), so an answer means ready. */
	async #start(): Promise<void> {
		const container = this.ctx.container;
		if (!container) throw new Error('No container is configured');
		if (!container.running) container.start();
		await container.setInactivityTimeout(AWAKE_MS);
		for (let left = START_TRIES; ; left--) {
			try {
				const ready = await container
					.getTcpPort(PORT)
					.fetch('http://voice/', { signal: AbortSignal.timeout(1000) });
				await ready.body?.cancel();
				if (ready.ok) return;
			} catch (error) {
				if (left <= 0) throw new Error('The container did not start', { cause: error });
			}
			await scheduler.wait(START_WAIT_MS);
		}
	}
}

/** Where a phrase is kept: by voice, pace and the hash of its words, never the words. */
async function keyOf({ voice, text }: PhraseRequest): Promise<string> {
	return `${NARRATOR_VOICES[voice]}/${SPEED}/${await sha256Hex(text)}.mp3`;
}

const mp3 = (body: BodyInit) =>
	new Response(body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });

/** Answers a phrase from R2, or has it made. */
export async function voiceLine(request: Request, env: VoiceEnv): Promise<Response> {
	const ask = (await request.json().catch(() => undefined)) as Partial<PhraseRequest> | undefined;
	if (
		!ask ||
		!isNarratorVoice(ask.voice) ||
		typeof ask.text !== 'string' ||
		ask.text.length > PHRASE_MAX ||
		!/[\p{L}\p{N}]/u.test(ask.text)
	)
		return text('Bad phrase', 400);
	const phrase = { voice: ask.voice, text: ask.text };
	const key = await keyOf(phrase);
	const kept = await env.LINES.get(key);
	if (kept) return mp3(kept.body);
	const made = await env.VOICE_MAKER.getByName('maker').make(key, phrase);
	if (made === 'full') return text('No more new phrases today', 503);
	return made === 'failed' ? text('Not made', 503) : mp3(made);
}

export default {
	fetch: (request, env) => voiceLine(request, env)
} satisfies ExportedHandler<VoiceEnv>;
