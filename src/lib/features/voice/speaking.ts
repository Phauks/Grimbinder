/**
 * Who is talking in the call, measured on this device from the voices it plays and its own
 * microphone (Trevor, 2026-12-17: "when someone is talking, you should see their video get
 * highlighted"). Nothing goes to the room: each device hears loudness for itself. The others'
 * comes from the browser's own counts (core/sync/heard-voices.ts); its own voice isn't played
 * here, so it is measured from the microphone.
 */
import { heardVoices, loudnessBetween, type Heard } from '#lib/core/sync/heard-voices.ts';

/** Loudness, as the root mean square of a sample, above which this device's owner is talking. */
const TALKING = 0.02;
/**
 * The same for the others, whose loudness is that of a quarter of a second, not its loudest
 * moment. Played a recorded voice at four volumes, it lights a face about as long as TALKING
 * does on short samples (2026-12-24).
 */
const HEARD = 0.014;
/** How long a face stays lit after the last loud moment, so it doesn't flicker between words. */
const HOLD_MS = 600;
const TICK_MS = 100;
const LISTEN_MS = 250;

interface Measured {
	stream: MediaStream;
	source: MediaStreamAudioSourceNode;
	analyser: AnalyserNode;
	samples: Float32Array<ArrayBuffer>;
}

/** Someone's voice, by speaker id. */
export interface Voice {
	id: string;
	stream: MediaStream;
}

export class SpeakingMeter {
	readonly #report: (ids: readonly string[]) => void;
	readonly #stats: () => Promise<RTCStatsReport> | undefined;
	#context: AudioContext | undefined;
	#own: (Measured & { id: string }) | undefined;
	/** Whose voice each track is. */
	#others = new Map<string, string>();
	#heard = new Map<string, Heard>();
	readonly #loud = new Map<string, number>();
	#ticking: ReturnType<typeof setInterval> | undefined;
	#listening: ReturnType<typeof setInterval> | undefined;
	#last = '';

	/**
	 * `report` hears who is talking whenever that changes; `stats` gives the call's counts, or
	 * nothing while there is no connection.
	 */
	constructor(
		report: (ids: readonly string[]) => void,
		stats: () => Promise<RTCStatsReport> | undefined
	) {
		this.#report = report;
		this.#stats = stats;
	}

	/** Listens to these voices, and to this device's `own`, from now on; any others stop. */
	watch(others: readonly Voice[], own?: Voice): void {
		this.#others = new Map(
			others.flatMap(({ id, stream }) => stream.getAudioTracks().map((track) => [track.id, id]))
		);
		if (this.#own?.stream !== own?.stream) this.#measure(own);
		const known = new Set([...others.map(({ id }) => id), own?.id]);
		for (const id of this.#loud.keys()) if (!known.has(id)) this.#loud.delete(id);
		if (this.#others.size) this.#listening ??= setInterval(() => void this.#listen(), LISTEN_MS);
		else this.#deafen();
		if (this.#others.size || this.#own) this.#ticking ??= setInterval(() => this.#tick(), TICK_MS);
		else this.#idle();
	}

	/** Whether it can hear its owner now: browsers hold that back until the person presses the page. */
	get hearing(): boolean {
		return this.#context?.state === 'running';
	}

	stop(): void {
		this.#measure(undefined);
		this.#others = new Map();
		this.#loud.clear();
		this.#deafen();
		this.#idle();
		void this.#context?.close().catch(() => {});
		this.#context = undefined;
	}

	/** Measures `own` from its microphone, or no longer. */
	#measure(own: Voice | undefined): void {
		this.#own?.source.disconnect();
		this.#own = undefined;
		if (!own?.stream.getAudioTracks().length) return;
		this.#context ??= new AudioContext();
		void this.#context.resume().catch(() => {});
		const source = this.#context.createMediaStreamSource(own.stream);
		const analyser = this.#context.createAnalyser();
		analyser.fftSize = 512;
		source.connect(analyser);
		const samples = new Float32Array(analyser.fftSize);
		this.#own = { ...own, source, analyser, samples };
	}

	#deafen(): void {
		clearInterval(this.#listening);
		this.#listening = undefined;
		this.#heard = new Map();
	}

	#idle(): void {
		clearInterval(this.#ticking);
		this.#ticking = undefined;
		this.#tell([]);
	}

	/** Reads how loud the others have been since the last look. */
	async #listen(): Promise<void> {
		const report = await this.#stats()?.catch(() => undefined);
		// Stopped while the browser counted.
		if (!report || !this.#listening) return;
		const heard = heardVoices(report.values());
		const now = Date.now();
		for (const [track, sound] of heard) {
			const id = this.#others.get(track);
			if (id && loudnessBetween(this.#heard.get(track), sound) > HEARD) this.#loud.set(id, now);
		}
		this.#heard = heard;
	}

	#tick(): void {
		const now = Date.now();
		if (this.#own) {
			this.#own.analyser.getFloatTimeDomainData(this.#own.samples);
			if (loudness(this.#own.samples) > TALKING) this.#loud.set(this.#own.id, now);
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
