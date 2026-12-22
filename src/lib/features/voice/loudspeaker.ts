/**
 * Plays each voice in the call at the volume set for it on this device (call-volumes.svelte.ts).
 *
 * An audio element does it alone up to 100%. It can't go louder, and an iPhone or iPad ignores
 * its volume (bugs.webkit.org/show_bug.cgi?id=176045), so there the sound goes through a Web
 * Audio gain instead, with the element left playing but muted: Safari only gives Web Audio a
 * call's sound while an element plays it (bugs.webkit.org/show_bug.cgi?id=230902). Until the
 * browser lets Web Audio start, which can take a tap, the element plays as near to the volume
 * as it can, so nobody is ever silent by mistake.
 *
 * Echo cancellation still hears it: in Chromium 159 on Linux, a voice played into its own
 * microphone at 200% through a gain came back over 65 dB quieter, as from an element
 * (measured 2026-12-22).
 */
import { thisPlatform } from './call-media.ts';

/** How one voice is played: its element's volume, and the gain when Web Audio plays it. */
export interface Playing {
	muted: boolean;
	element: number;
	gain?: number;
}

/**
 * How to play a voice at `volume` where the element's own volume works (`settable`) or not, and
 * Web Audio is `running` or not yet.
 */
export function playing(volume: number, settable: boolean, running: boolean): Playing {
	if (volume <= 0) return { muted: true, element: 0 };
	if (needsGain(volume, settable) && running) return { muted: true, element: 1, gain: volume };
	return { muted: false, element: Math.min(1, volume) };
}

/** Whether an element alone can't play at `volume`. */
function needsGain(volume: number, settable: boolean): boolean {
	return volume > 1 || (!settable && volume > 0 && volume !== 1);
}

interface Voice {
	element: HTMLAudioElement;
	stream: MediaStream;
	volume: number;
	nodes?: { source: MediaStreamAudioSourceNode; gain: GainNode };
}

export class Loudspeaker {
	#context: AudioContext | undefined;
	readonly #voices = new Set<Voice>();
	readonly #settable = !thisPlatform().startsWith('ios');

	/** Plays `stream`, already playing in `element`, at the volume last given to `at`. */
	add(element: HTMLAudioElement, stream: MediaStream): { at(volume: number): void; stop(): void } {
		const voice: Voice = { element, stream, volume: 1 };
		this.#voices.add(voice);
		return {
			at: (volume) => {
				voice.volume = volume;
				if (needsGain(volume, this.#settable)) this.#start();
				this.#play(voice);
			},
			stop: () => {
				this.#voices.delete(voice);
				this.#unplug(voice);
			}
		};
	}

	/** The game screen is going. */
	stop(): void {
		for (const voice of this.#voices) this.#unplug(voice);
		this.#voices.clear();
		removeEventListener('pointerdown', this.#resume, true);
		void this.#context?.close().catch(() => {});
		this.#context = undefined;
	}

	/** Web Audio, from the first voice that needs it. */
	#start(): void {
		if (!this.#context) {
			this.#context = new AudioContext();
			// A phone call or a blocked start stops it: the elements take over until it is back.
			this.#context.addEventListener('statechange', () => {
				for (const voice of this.#voices) this.#play(voice);
			});
			addEventListener('pointerdown', this.#resume, true);
		}
		this.#resume();
	}

	readonly #resume = () => {
		if (this.#context?.state !== 'running') void this.#context?.resume().catch(() => {});
	};

	#play(voice: Voice): void {
		const { element, stream, volume } = voice;
		const context = this.#context?.state === 'running' ? this.#context : undefined;
		const how = playing(volume, this.#settable, !!context);
		if (context && how.gain !== undefined) {
			voice.nodes ??= plug(context, stream);
			voice.nodes.gain.gain.value = how.gain;
		} else {
			this.#unplug(voice);
		}
		element.volume = how.element;
		element.muted = how.muted;
	}

	#unplug(voice: Voice): void {
		voice.nodes?.source.disconnect();
		voice.nodes?.gain.disconnect();
		voice.nodes = undefined;
	}
}

function plug(context: AudioContext, stream: MediaStream): Voice['nodes'] & object {
	const source = context.createMediaStreamSource(stream);
	const gain = context.createGain();
	source.connect(gain).connect(context.destination);
	return { source, gain };
}
