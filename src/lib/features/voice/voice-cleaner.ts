/**
 * Noise removal for this device's own voice (Trevor, 2026-12-22, picked "Noise removal" from the
 * Discord ideas): Strong puts a speech model (voice-filter.ts) between the microphone and the
 * call, so typing, a fan or someone eating stays out of it. It all happens on this device.
 *
 * It never costs anyone their voice: wherever the model can't run (an old browser, a phone too
 * slow, sound the browser holds back until a tap) the microphone's own track is what is sent.
 */
import { callSettings } from './call-settings.svelte.ts';
import type * as VoiceFilter from './voice-filter.ts';

/** How long sound may take to start before the microphone's own track is sent meanwhile. */
const START_MS = 500;

const load = () => import('./voice-filter.ts');
let trial: Promise<boolean> | undefined;

/** Whether Strong works on this device: tried once a visit. */
export function strongHere(): Promise<boolean> {
	trial ??= load()
		.then((filter) => filter.runsHere())
		.catch((error: unknown) => {
			console.warn('noise removal', String(error));
			return false;
		});
	return trial;
}

/** Whether the browser should remove noise itself as it opens the microphone. */
export async function browserCleans(): Promise<boolean> {
	const { noise } = callSettings.current;
	return noise === 'strong' ? !(await strongHere()) : noise === 'standard';
}

/** One microphone track being cleaned. */
interface Cleaning {
	raw: MediaStreamTrack;
	context: AudioContext;
	filter: Awaited<ReturnType<typeof VoiceFilter.speechFilter>>;
	track: MediaStreamTrack;
	end: AbortController;
}

export class VoiceCleaner {
	#now: Cleaning | undefined;
	readonly #changed: () => void;

	/** `changed` hears when what `clean` gives may be another track: sound started, or stopped. */
	constructor(changed: () => void = () => {}) {
		this.#changed = changed;
	}

	/** What to send for the microphone's `raw` track: its cleaned voice, or `raw` itself. */
	async clean(raw: MediaStreamTrack): Promise<MediaStreamTrack> {
		if (callSettings.current.noise !== 'strong' || !(await strongHere())) {
			this.stop();
			return raw;
		}
		try {
			if (this.#now?.raw !== raw) {
				this.stop();
				this.#now = await this.#start(raw);
			}
			const { context, track } = this.#now;
			return context.state === 'running' ? track : raw;
		} catch (error) {
			console.warn('noise removal', String(error));
			this.stop();
			return raw;
		}
	}

	async #start(raw: MediaStreamTrack): Promise<Cleaning> {
		const { FILTER_RATE, speechFilter } = await load();
		const context = new AudioContext({ sampleRate: FILTER_RATE });
		try {
			const filter = await speechFilter(context);
			const source = context.createMediaStreamSource(new MediaStream([raw]));
			const out = new MediaStreamAudioDestinationNode(context, { channelCount: 1 });
			source.connect(filter).connect(out);
			await Promise.race([
				context.resume().catch(() => {}),
				new Promise((resolve) => setTimeout(resolve, START_MS))
			]);
			const end = new AbortController();
			const { signal } = end;
			context.addEventListener('statechange', this.#changed, { signal });
			filter.addEventListener(
				'processorerror',
				() => {
					trial = Promise.resolve(false);
					this.#changed();
				},
				{ signal }
			);
			// Held back until a tap (autoplay rules), or stopped by a phone call or the app going away.
			const resume = () => void (context.state !== 'running' && context.resume().catch(() => {}));
			document.addEventListener('pointerup', resume, { signal });
			document.addEventListener('visibilitychange', resume, { signal });
			return { raw, context, filter, track: out.stream.getAudioTracks()[0], end };
		} catch (error) {
			void context.close();
			throw error;
		}
	}

	/** Lets go of the model; the microphone's own track is its owner's to stop. */
	stop(): void {
		const now = this.#now;
		if (!now) return;
		this.#now = undefined;
		now.end.abort();
		now.filter.destroy();
		now.track.stop();
		void now.context.close();
	}
}
