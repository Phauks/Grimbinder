/**
 * Writes captions on this device (Trevor, 2026-12-23, picked "24 MB model, no server"): each
 * voice it plays whose owner agreed is cut into lines on the audio thread (listen.worklet.ts)
 * and written as text by the model in a worker (captions-model.worker.ts). The voices are the
 * ones the room already sends it, so it never writes down what its owner couldn't hear, and
 * neither the sound nor the text goes anywhere from here.
 */
import { MODEL_RATE } from '#lib/core/transcribe/pcm.ts';
import type { GateEvent } from '#lib/core/transcribe/speech-gate.ts';
import type { TranscriptLine } from '#lib/core/transcribe/transcript.ts';
import type { FromModel, Said, ToModel } from './captions-model.worker.ts';
import ModelWorker from './captions-model.worker.ts?worker';
import workletUrl from './listen.worklet.ts?worker&url';

/** A voice playing on this device: whose, and its sound. */
export interface Voice {
	speaker: string;
	stream: MediaStream;
}

/** How long after someone stops talking their line ends: the gate's pause, less what it keeps. */
const PAUSE_MS = 500;

/** A finished line; its text is none when this device was too slow to write it. */
export type Written = Omit<TranscriptLine, 'text'> & { text?: string };

interface Hooks {
	line: (line: Written) => void;
	/** Whose words are on their way: talking now, or said and not written yet. */
	talking: (speakers: string[]) => void;
	failed: (why: string) => void;
}

/** One voice being listened to. */
interface Heard extends Voice {
	source: MediaStreamAudioSourceNode;
	node: AudioWorkletNode;
}

export class VoiceListener {
	readonly #hooks: Hooks;
	readonly #worker = new ModelWorker();
	readonly #context = new AudioContext();
	readonly #end = new AbortController();
	readonly #ready: Promise<void>;
	#heard: Heard[] = [];
	/** The voices it should hear now, and whose they are. */
	#voices: readonly Voice[] = [];
	/** Who has a line open on the audio thread. */
	#open = new Map<AudioWorkletNode, string>();
	/** Who said each line the model hasn't written yet, by the line's id. */
	#writing = new Map<string, string>();

	/** Starts the model from the files on this device; `runtime` is its runtime's address. */
	constructor(runtime: string, hooks: Hooks) {
		this.#hooks = hooks;
		const { signal } = this.#end;
		this.#worker.addEventListener('message', (event: MessageEvent<FromModel>) =>
			this.#wrote(event.data)
		);
		this.#worker.addEventListener('error', (event) => this.#failed(event.message));
		this.#tell({ type: 'open', runtime });
		// Held back until a press (autoplay rules), or stopped by a phone call.
		const resume = () => {
			if (!signal.aborted && this.#context.state !== 'running')
				void this.#context.resume().catch(() => {});
		};
		addEventListener('pointerdown', resume, { signal, capture: true });
		document.addEventListener('visibilitychange', resume, { signal });
		resume();
		this.#ready = this.#context.audioWorklet.addModule(workletUrl);
		this.#ready.catch((error: unknown) => this.#failed(String(error)));
	}

	#tell(message: ToModel, move: Transferable[] = []): void {
		this.#worker.postMessage(message, move);
	}

	#failed(why: string): void {
		if (!this.#end.signal.aborted) this.#hooks.failed(why);
	}

	/** The names to spell right. */
	names(names: string[]): void {
		this.#tell({ type: 'names', names });
	}

	/** Listens to just these voices from now on. */
	async hear(voices: readonly Voice[]): Promise<void> {
		this.#voices = voices;
		await this.#ready.catch(() => {});
		if (this.#end.signal.aborted) return;
		const wanted = (one: Voice) =>
			this.#voices.some(({ speaker, stream }) => speaker === one.speaker && stream === one.stream);
		for (const heard of this.#heard) if (!wanted(heard)) this.#unplug(heard);
		this.#heard = this.#heard.filter(wanted);
		for (const voice of this.#voices)
			if (
				!this.#heard.some(
					({ speaker, stream }) => speaker === voice.speaker && stream === voice.stream
				)
			)
				this.#plug(voice);
	}

	#plug({ speaker, stream }: Voice): void {
		try {
			const source = this.#context.createMediaStreamSource(stream);
			const node = new AudioWorkletNode(this.#context, 'captions-listen', {
				channelCount: 1,
				channelCountMode: 'explicit'
			});
			node.port.onmessage = ({ data }: MessageEvent<GateEvent>) => this.#cut(node, speaker, data);
			// It plays nothing, but Safari runs only what leads to the loudspeaker.
			source.connect(node).connect(this.#context.destination);
			this.#heard.push({ speaker, stream, source, node });
		} catch (error) {
			// Its track ended before it was plugged in.
			console.warn('captions', String(error));
		}
	}

	#unplug({ source, node }: Heard): void {
		source.disconnect();
		node.disconnect();
		// What was being said is still a line, which comes back before the node is let go.
		node.port.postMessage('end');
	}

	#cut(node: AudioWorkletNode, speaker: string, event: GateEvent): void {
		if (this.#end.signal.aborted) return;
		if (event.kind === 'start') this.#open.set(node, speaker);
		else {
			this.#open.delete(node);
			if (event.pcm.length) this.#said(speaker, event.pcm as Int16Array<ArrayBuffer>);
		}
		this.#tellTalking();
	}

	#tellTalking(): void {
		this.#hooks.talking([...new Set([...this.#open.values(), ...this.#writing.values()])]);
	}

	#said(speaker: string, pcm: Int16Array<ArrayBuffer>): void {
		const endedAt = Date.now() - PAUSE_MS;
		const startedAt = Math.round(endedAt - (pcm.length * 1000) / MODEL_RATE);
		const said: Said = { id: crypto.randomUUID(), speaker, startedAt, endedAt };
		this.#writing.set(said.id, speaker);
		this.#tell({ type: 'line', said, pcm }, [pcm.buffer]);
	}

	#wrote(message: FromModel): void {
		if (this.#end.signal.aborted) return;
		if (message.type === 'failed') return this.#failed(message.why);
		const { said, text } = message;
		this.#writing.delete(said.id);
		// A cough or a hum has no words in it, and so no line.
		if (text !== '') this.#hooks.line({ ...said, text, heardAt: Date.now() });
		this.#tellTalking();
	}

	stop(): void {
		this.#end.abort();
		for (const heard of this.#heard) this.#unplug(heard);
		this.#heard = [];
		this.#worker.terminate();
		void this.#context.close().catch(() => {});
	}
}
