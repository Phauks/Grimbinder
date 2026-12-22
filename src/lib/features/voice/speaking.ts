/**
 * Who is talking in the call, measured on this device from the voices it plays and its own
 * microphone (Trevor, 2026-12-17: "when someone is talking, you should see their video get
 * highlighted"). Nothing goes to the room: each device hears loudness for itself.
 */

/** Loudness, as the root mean square of a sample, above which someone counts as talking. */
const TALKING = 0.02;
/** How long a face stays lit after the last loud moment, so it doesn't flicker between words. */
const HOLD_MS = 600;
const TICK_MS = 100;

interface Measured {
	stream: MediaStream;
	source: MediaStreamAudioSourceNode;
	analyser: AnalyserNode;
	samples: Float32Array<ArrayBuffer>;
}

export class SpeakingMeter {
	readonly #report: (ids: readonly string[]) => void;
	#context: AudioContext | undefined;
	readonly #measured = new Map<string, Measured>();
	readonly #loud = new Map<string, number>();
	#timer: ReturnType<typeof setInterval> | undefined;
	#last = '';

	/** `report` hears who is talking whenever that changes. */
	constructor(report: (ids: readonly string[]) => void) {
		this.#report = report;
	}

	/** Measures these voices, by id, from now on; any others stop. */
	watch(voices: readonly { id: string; stream: MediaStream }[]): void {
		const wanted = new Map(voices.map((v) => [v.id, v.stream]));
		for (const [id, one] of this.#measured) if (wanted.get(id) !== one.stream) this.#forget(id);
		if (!wanted.size) return this.#idle();
		this.#context ??= new AudioContext();
		void this.#context.resume().catch(() => {});
		for (const [id, stream] of wanted) {
			if (this.#measured.has(id) || !stream.getAudioTracks().length) continue;
			const source = this.#context.createMediaStreamSource(stream);
			const analyser = this.#context.createAnalyser();
			analyser.fftSize = 512;
			source.connect(analyser);
			this.#measured.set(id, {
				stream,
				source,
				analyser,
				samples: new Float32Array(analyser.fftSize)
			});
		}
		this.#timer ??= setInterval(() => this.#tick(), TICK_MS);
	}

	/** Whether it can hear now: browsers hold measuring back until the person taps the page. */
	get hearing(): boolean {
		return this.#context?.state === 'running';
	}

	stop(): void {
		for (const id of [...this.#measured.keys()]) this.#forget(id);
		this.#idle();
		void this.#context?.close().catch(() => {});
		this.#context = undefined;
	}

	#forget(id: string): void {
		this.#measured.get(id)?.source.disconnect();
		this.#measured.delete(id);
		this.#loud.delete(id);
	}

	#idle(): void {
		clearInterval(this.#timer);
		this.#timer = undefined;
		this.#tell([]);
	}

	#tick(): void {
		const now = Date.now();
		for (const [id, one] of this.#measured) {
			one.analyser.getFloatTimeDomainData(one.samples);
			if (loudness(one.samples) > TALKING) this.#loud.set(id, now);
		}
		this.#tell([...this.#loud].filter(([, at]) => now - at < HOLD_MS).map(([id]) => id));
	}

	#tell(ids: string[]): void {
		const key = ids.toSorted().join(' ');
		if (key === this.#last) return;
		this.#last = key;
		this.#report(ids);
	}
}

/** The root mean square of a sample of sound. */
export function loudness(samples: Float32Array): number {
	let sum = 0;
	for (const sample of samples) sum += sample * sample;
	return samples.length ? Math.sqrt(sum / samples.length) : 0;
}
