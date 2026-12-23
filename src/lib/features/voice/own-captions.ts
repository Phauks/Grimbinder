/**
 * This device sends its own voice for captions (Trevor, 2026-12-23: "Build it, with today's way
 * as backup"): it cuts what it says into lines, compresses each and posts it to the room's
 * Transcriber, rather than the call's server streaming every second of it there. Captions come
 * about a second sooner, for about half the cost.
 *
 * It is only ever a quicker way. The room says where lines go, and only while someone else reads
 * captions; when anything here doesn't work, the device says so and the server streams it again.
 */
import { VOICE_RATE } from '#lib/core/sync/voice-gate.ts';
import { LINE_HEADER } from '#lib/core/transcribe/own-lines.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import type { OwnVoiceMessage } from './own-captions.worklet.ts';
import workletUrl from './own-captions.worklet.ts?worker&url';

/** With no sound this long, the browser is holding it back: the server streams it instead. */
const SILENT_MS = 5_000;
/**
 * A start this slow to arrive is given up on: who heard the line begin would be read too late,
 * and someone who came in since would get its first words.
 */
const START_MS = 3_000;
const SEND_MS = 15_000;
/** Lines that may fail to arrive in a row before the server streams it instead. */
const FAILURES = 3;
/** How long a line in progress may take to be handed over as listening stops. */
const END_MS = 1_000;

/** Whether this browser has what it takes; whether it works shows once it is tried. */
const canHere = () => typeof AudioWorkletNode !== 'undefined' && typeof WebAssembly !== 'undefined';

export class OwnCaptions {
	readonly #say: (on: boolean) => void;
	/** It didn't work on this device, so it isn't offered again until the app is opened again. */
	static #broken = false;
	#path: string | undefined;
	#voice: MediaStream | undefined;
	#stop: (() => void) | undefined;
	/** Its owner lets their voice be captioned. */
	#agreed = false;
	/** Offered since it last joined, or getting ready to. */
	#offered = true;
	#line = 0;
	#failed = 0;

	/** `say` tells the room whether this device sends its own lines. */
	constructor(say: (on: boolean) => void) {
		this.#say = say;
	}

	/** In the call, with a new session, which the room knows nothing of yet. */
	joined(): void {
		this.#failed = 0;
		this.#offered = false;
		void this.#offer();
	}

	/** Whether its owner lets their voice be captioned. */
	agreed(on: boolean): void {
		this.#agreed = on;
		void this.#offer();
	}

	/** Offers to send its own lines, once it could at once: until then the server streams them. */
	async #offer(): Promise<void> {
		if (this.#offered || !this.#agreed || !canHere() || OwnCaptions.#broken) return;
		this.#offered = true;
		try {
			await (await import('./own-line-file.ts')).encoder();
			this.#say(true);
		} catch (error) {
			// Offline, or an old build's file: the next time it joins may do better.
			console.warn('own captions', String(error));
		}
	}

	/** Where the room takes this device's lines now; nowhere, it stops listening. */
	to(path: string | undefined): void {
		if (path === this.#path) return;
		this.#path = path;
		this.#restart();
	}

	/** The voice the call sends now; none while the microphone is off. */
	listen(voice: MediaStream | undefined): void {
		if (voice === this.#voice) return;
		this.#voice = voice;
		this.#restart();
	}

	#restart(): void {
		this.#stop?.();
		this.#stop = undefined;
		if (this.#path && this.#voice) this.#stop = this.#start(this.#path, this.#voice);
	}

	/** Gives up: the server streams this voice again, as it does for a device that never offered. */
	#giveUp(why: unknown, broken = true): void {
		console.warn('own captions', String(why));
		if (broken) OwnCaptions.#broken = true;
		this.#say(false);
		this.to(undefined);
	}

	/** Listens to `voice` and sends its lines to `path`; returns what stops it. */
	#start(path: string, voice: MediaStream): () => void {
		const end = new AbortController();
		const { signal } = end;
		let context: AudioContext | undefined;
		let node: AudioWorkletNode | undefined;
		let heard = true;
		const fail = (why: unknown) => void (!signal.aborted && this.#giveUp(why));
		const open = async () => {
			context = new AudioContext({ sampleRate: VOICE_RATE });
			// Held back until a press (autoplay rules), or stopped by a phone call.
			const resume = () => void (context?.state !== 'running' && context?.resume().catch(() => {}));
			document.addEventListener('pointerup', resume, { signal });
			document.addEventListener('visibilitychange', resume, { signal });
			await context.audioWorklet.addModule(workletUrl);
			if (signal.aborted) return;
			node = new AudioWorkletNode(context, 'own-captions', {
				numberOfOutputs: 0,
				channelCount: 1,
				channelCountMode: 'explicit'
			});
			node.addEventListener('processorerror', () => fail('the audio thread stopped'), { signal });
			let line = 0;
			let started: Promise<boolean> | undefined;
			node.port.onmessage = ({ data }: MessageEvent<OwnVoiceMessage>) => {
				heard = true;
				if (data.kind === 'ended') void context?.close();
				else if (data.kind === 'start') {
					line = ++this.#line;
					started = this.#post(path, line, START_MS);
				} else if (data.kind === 'clip' && data.pcm.length && started)
					void this.#send(path, line, started, data.pcm);
			};
			context.createMediaStreamSource(voice).connect(node);
			resume();
		};
		const watch = setInterval(() => {
			if (!heard) this.#giveUp(`no sound, ${context?.state}`, false);
			heard = false;
		}, SILENT_MS);
		void open().catch(fail);
		return () => {
			end.abort();
			clearInterval(watch);
			// The line in progress is still said; a context held back never answers.
			node?.port.postMessage('end');
			setTimeout(() => void (context?.state !== 'closed' && context?.close()), END_MS);
		};
	}

	/** Sends a finished line, if its start reached the room in time. */
	async #send(
		path: string,
		line: number,
		started: Promise<boolean>,
		pcm: Int16Array
	): Promise<void> {
		try {
			const { lineFile } = await import('./own-line-file.ts');
			const [file, there] = await Promise.all([lineFile(pcm), started]);
			const arrived = there && (await this.#post(path, line, SEND_MS, file));
			// The room moved on to another path, or to none: nothing went wrong here.
			if (path !== this.#path) return;
			this.#failed = arrived ? 0 : this.#failed + 1;
			if (this.#failed >= FAILURES) this.#giveUp('lines do not arrive', false);
		} catch (error) {
			if (path === this.#path) this.#giveUp(error);
		}
	}

	/** Posts a line's start (no `file`) or its sound; whether it arrived. */
	async #post(path: string, line: number, within: number, file?: Uint8Array): Promise<boolean> {
		try {
			const { ok } = await fetchWithTimeout(path, {
				method: 'POST',
				headers: { [LINE_HEADER]: String(line) },
				body: file as BodyInit | undefined,
				timeoutMs: within
			});
			return ok;
		} catch {
			return false;
		}
	}
}
