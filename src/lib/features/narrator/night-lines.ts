/**
 * The narrator's phrases in Bella's voice (Trevor, 2026-12-23: made when needed, on our own
 * Cloudflare), fetched before the night so reading it needs no internet. A phrase is asked for
 * once: after that it is this device's (the service worker's cache for files stored on first
 * use, so Settings > Storage counts and clears it) and, while the app is open, decoded.
 */
import type { NarratedStep } from '#lib/core/rules/night/narration.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	DEFAULT_NARRATOR_VOICE,
	NARRATOR_VOICE_PATH,
	PHRASE_MAX,
	phrasesOf,
	type PhraseRequest
} from '#lib/core/voice/narrator-voice.ts';
import { RUNTIME_CACHE } from '#lib/features/offline/cache-rules.ts';
import { audio } from '#lib/features/sound/sound.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/** Asked for at the same time: the server makes new ones one after another. */
const AT_ONCE = 4;

/** Every phrase ready to play, by its words. */
const ready = new Map<string, AudioBuffer>();
const coming = new Map<string, Promise<boolean>>();

/** A phrase ready to play. */
export const phraseSound = (text: string): AudioBuffer | undefined => ready.get(text);

/** Every line these steps read. */
const linesOf = (steps: readonly NarratedStep[]) =>
	steps.flatMap((step) => [...step.wake, ...step.sleep]);

/** Every line of these steps can be read in Bella's voice. */
export function nightReady(steps: readonly NarratedStep[]): boolean {
	return linesOf(steps).every((line) => phrasesOf(line).every(({ text }) => ready.has(text)));
}

/** This device's copies, or none where the browser keeps no files (a private window). */
const kept = () => caches.open(RUNTIME_CACHE).catch(() => undefined);

async function fileOf(text: string): Promise<ArrayBuffer | undefined> {
	const cache = typeof caches === 'undefined' ? undefined : await kept();
	const key = `${NARRATOR_VOICE_PATH}/${DEFAULT_NARRATOR_VOICE}/${await sha256Hex(text)}`;
	const copy = await cache?.match(key);
	if (copy) return copy.arrayBuffer();
	const ask: PhraseRequest = { voice: DEFAULT_NARRATOR_VOICE, text };
	const answer = await fetchWithTimeout(NARRATOR_VOICE_PATH, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(ask),
		timeoutMs: SLOW_FETCH_TIMEOUT_MS
	});
	if (!answer.ok) return undefined;
	// A full device still plays it now.
	await cache?.put(key, answer.clone()).catch(() => {});
	return answer.arrayBuffer();
}

/** Gets one phrase ready; false when there is none to be had now. */
function getReady(text: string): Promise<boolean> {
	if (ready.has(text)) return Promise.resolve(true);
	if (text.length > PHRASE_MAX) return Promise.resolve(false);
	let getting = coming.get(text);
	if (!getting) {
		getting = (async () => {
			const context = audio();
			const file = context && (await fileOf(text));
			if (!file) return false;
			ready.set(text, await context.decodeAudioData(file));
			return true;
		})()
			.catch(() => false)
			.finally(() => coming.delete(text));
		coming.set(text, getting);
	}
	return getting;
}

/**
 * Gets every line of these steps ready, in the order they are read. Stops at the first phrase
 * that can't be had: a night missing one is read in the device's own voice instead.
 */
export async function fetchNightLines(steps: readonly NarratedStep[]): Promise<void> {
	const texts = [
		...new Set(linesOf(steps).flatMap((line) => phrasesOf(line).map(({ text }) => text)))
	];
	let next = 0;
	let missing = false;
	await Promise.all(
		Array.from({ length: AT_ONCE }, async () => {
			while (!missing && next < texts.length) {
				if (!(await getReady(texts[next++]))) missing = true;
			}
		})
	);
}
