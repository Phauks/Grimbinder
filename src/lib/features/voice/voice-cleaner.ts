/**
 * What happens to this device's own voice between the microphone and the call, all of it here on
 * the device. Noise removal (Trevor, 2026-12-22, picked from the Discord ideas): Strong puts a
 * speech model there (voice-filter.ts), so typing, a fan or someone eating stays out. Microphone
 * sensitivity (Trevor, 2026-12-23): what is too quiet is left out (voice-gate.worklet.ts).
 *
 * It never costs anyone their voice: wherever this can't run (an old browser, a phone too
 * slow, sound the browser holds back until a tap) the microphone's own track is what is sent.
 */
import { holdsBack, VOICE_RATE, type GateSetting } from '#lib/core/sync/voice-gate.ts';
import { callSettings } from './call-settings.svelte.ts';
import type * as VoiceFilter from './voice-filter.ts';
import gateUrl from './voice-gate.worklet.ts?worker&url';

/** How long sound may take to start before the microphone's own track is sent meanwhile. */
const START_MS = 500;

const load = () => import('./voice-filter.ts');
let trial: Promise<boolean> | undefined;
/** Sensitivity stopped working here, so the voice goes without it from now on. */
let gateBroke = false;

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

/** How loud the voice must be now: with Push to talk, the key alone decides. */
function gateNow(): GateSetting {
	const { talk, sensitivity } = callSettings.current;
	return talk === 'push' ? { level: 0, auto: false } : { ...sensitivity };
}

/** What the voice goes through now. */
interface Steps {
	filter: boolean;
	gate: boolean;
}

/** One microphone track being cleaned. */
interface Cleaning {
	raw: MediaStreamTrack;
	steps: Steps;
	context: AudioContext;
	filter?: Awaited<ReturnType<typeof VoiceFilter.speechFilter>>;
	gate?: AudioWorkletNode;
	track: MediaStreamTrack;
	end: AbortController;
}

/** Sensitivity in `context`; none where it can't run, so the voice goes on without it. */
async function openGate(context: AudioContext): Promise<AudioWorkletNode | undefined> {
	try {
		await context.audioWorklet.addModule(gateUrl);
		return new AudioWorkletNode(context, 'voice-gate', {
			channelCount: 1,
			channelCountMode: 'explicit',
			outputChannelCount: [1],
			processorOptions: gateNow()
		});
	} catch (error) {
		console.warn('microphone sensitivity', String(error));
	}
}

export class VoiceCleaner {
	#now: Cleaning | undefined;
	readonly #changed: () => void;
	readonly #gated: boolean;

	/**
	 * `changed` hears when what `clean` gives may be another track: sound started, or stopped.
	 * Without `gated`, what is too quiet stays in, to be shown (mic-check.svelte.ts).
	 */
	constructor(changed: () => void = () => {}, gated = true) {
		this.#changed = changed;
		this.#gated = gated;
	}

	/**
	 * What to send for the microphone's `raw` track: the voice as the person set it, or `raw`
	 * itself. Asked again when they change something, the same voice takes it on as it goes.
	 */
	async clean(raw: MediaStreamTrack): Promise<MediaStreamTrack> {
		const filter = callSettings.current.noise === 'strong' && (await strongHere());
		const setting = gateNow();
		const gate = this.#gated && holdsBack(setting) && !gateBroke;
		if (!filter && !gate) {
			this.stop();
			return raw;
		}
		try {
			const now = this.#now;
			if (now?.raw !== raw || now.steps.filter !== filter || now.steps.gate !== gate) {
				this.stop();
				this.#now = await this.#start(raw, { filter, gate });
			}
			const { context, track, gate: node } = this.#now!;
			node?.port.postMessage(setting);
			return context.state === 'running' ? track : raw;
		} catch (error) {
			console.warn('noise removal or sensitivity', String(error));
			this.stop();
			return raw;
		}
	}

	async #start(raw: MediaStreamTrack, steps: Steps): Promise<Cleaning> {
		const context = new AudioContext({ sampleRate: VOICE_RATE });
		try {
			const filter = steps.filter ? await (await load()).speechFilter(context) : undefined;
			const gate = steps.gate ? await openGate(context) : undefined;
			const source = context.createMediaStreamSource(new MediaStream([raw]));
			const out = new MediaStreamAudioDestinationNode(context, { channelCount: 1 });
			[filter, gate, out].reduce<AudioNode>((from, to) => (to ? from.connect(to) : from), source);
			await Promise.race([
				context.resume().catch(() => {}),
				new Promise((resolve) => setTimeout(resolve, START_MS))
			]);
			const end = new AbortController();
			const { signal } = end;
			context.addEventListener('statechange', this.#changed, { signal });
			filter?.addEventListener(
				'processorerror',
				() => {
					trial = Promise.resolve(false);
					this.#changed();
				},
				{ signal }
			);
			gate?.addEventListener(
				'processorerror',
				() => {
					gateBroke = true;
					this.#changed();
				},
				{ signal }
			);
			// Held back until a tap (autoplay rules), or stopped by a phone call or the app going away.
			const resume = () => void (context.state !== 'running' && context.resume().catch(() => {}));
			document.addEventListener('pointerup', resume, { signal });
			document.addEventListener('visibilitychange', resume, { signal });
			return { raw, steps, context, filter, gate, track: out.stream.getAudioTracks()[0], end };
		} catch (error) {
			void context.close();
			throw error;
		}
	}

	/** Lets go of it all; the microphone's own track is its owner's to stop. */
	stop(): void {
		const now = this.#now;
		if (!now) return;
		this.#now = undefined;
		now.end.abort();
		now.filter?.destroy();
		now.track.stop();
		void now.context.close();
	}
}
