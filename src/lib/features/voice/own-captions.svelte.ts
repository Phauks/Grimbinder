/**
 * Trial: this device cuts its own voice into spoken lines and posts each one, compressed, to the
 * room's Transcriber, instead of the call's server streaming all of it there. The room says where
 * (`voice-caption-send`), and only while someone reads captions of this voice.
 */
import { MODEL_RATE } from '#lib/core/transcribe/pcm.ts';
import { SpeechGate, type GateEvent } from '#lib/core/transcribe/speech-gate.ts';
import { encodeVoice } from '#lib/core/record/opus.ts';
import { webmOf, WEBM_TYPE } from '#lib/core/record/webm.ts';
import opusUrl from '@evan/opus/wasm/opus.wasm?url';

const RATE = 48_000;
const STEP = RATE / MODEL_RATE;
/** Sends 20 ms of one channel at a time. */
const TAP = `registerProcessor('own-captions', class extends AudioWorkletProcessor {
	constructor() { super(); this.b = new Float32Array(960); this.n = 0; }
	process([[c]]) {
		if (c) for (const x of c) { this.b[this.n++] = x; if (this.n === 960) { this.port.postMessage(this.b.slice()); this.n = 0; } }
		return true;
	}
});`;

export class OwnCaptions {
	/** What it sent and what that took of this device, for the trial. */
	report = $state('');
	#path: string | undefined;
	#stream: MediaStream | undefined;
	#stop: (() => void) | undefined;
	#line = 0;
	#sent = { lines: 0, bytes: 0, seconds: 0, encodeMs: 0, gateMs: 0 };
	#wasm: Promise<WebAssembly.Module> | undefined;

	/** Where lines go now; nowhere, it stops listening. */
	to(path: string | undefined): void {
		if (path === this.#path) return;
		this.#path = path;
		this.#start();
	}

	/** The voice this device sends now. */
	listen(stream: MediaStream | undefined): void {
		if (stream === this.#stream) return;
		this.#stream = stream;
		this.#start();
	}

	#start(): void {
		this.#stop?.();
		this.#stop = undefined;
		const [path, stream] = [this.#path, this.#stream];
		if (!path || !stream) return;
		this.#wasm ??= fetch(opusUrl)
			.then((r) => r.arrayBuffer())
			.then((bytes) => WebAssembly.compile(bytes));
		const context = new AudioContext({ sampleRate: RATE });
		const gate = new SpeechGate();
		let on = true;
		this.#stop = () => {
			on = false;
			this.#handle(path, gate.flush());
			void context.close();
		};
		const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
		void context.audioWorklet.addModule(url).then(() => {
			URL.revokeObjectURL(url);
			if (!on) return;
			const tap = new AudioWorkletNode(context, 'own-captions', {
				channelCount: 1,
				channelCountMode: 'explicit'
			});
			tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
				const from = performance.now();
				const pcm = new Int16Array(data.length / STEP);
				for (let i = 0; i < pcm.length; i++) {
					const mean = (data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2]) / STEP;
					pcm[i] = Math.max(-32_768, Math.min(32_767, Math.round(mean * 32_767)));
				}
				const events = gate.push(pcm);
				this.#sent.gateMs += performance.now() - from;
				this.#handle(path, events);
			};
			context.createMediaStreamSource(stream).connect(tap);
		});
	}

	#handle(path: string, events: GateEvent[]): void {
		for (const event of events) {
			if (event.kind === 'start') {
				void this.#post(path, ++this.#line);
				continue;
			}
			const line = this.#line;
			if (event.pcm.length) void this.#encode(path, line, event.pcm);
		}
	}

	async #encode(path: string, line: number, pcm: Int16Array): Promise<void> {
		const wasm = await this.#wasm!;
		const from = performance.now();
		const file = webmOf(await encodeVoice(wasm, pcm), pcm.length);
		const sent = this.#sent;
		sent.encodeMs += performance.now() - from;
		sent.lines++;
		sent.bytes += file.length;
		sent.seconds += pcm.length / MODEL_RATE;
		this.report = JSON.stringify(sent);
		await this.#post(path, line, file);
	}

	async #post(path: string, line: number, file?: Uint8Array): Promise<void> {
		await fetch(path, {
			method: 'POST',
			headers: { 'X-Line': String(line), 'Content-Type': WEBM_TYPE },
			body: file as BodyInit | undefined
		}).catch(() => {});
	}
}
