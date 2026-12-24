/**
 * The captions' speech model at work: Moonshine Tiny on ONNX Runtime's WebAssembly, on one
 * thread, as more need a page cut off from other sites (cross-origin isolation), which ours isn't.
 *
 * Picked by measuring (2026-12-23, https://claude.ai/artifact/UfFudRFCaH6JcQFfhC6kJd): of the
 * models under 40 MB it wrote the most words right for its speed, in 0.14 s for each second of
 * speech on a laptop, and still kept up with the processor slowed four times.
 */
import * as ort from 'onnxruntime-web/wasm';
import { END, mostPieces, START, textOf } from '#lib/core/transcribe/model-text.ts';
import { MODEL_RATE } from '#lib/core/transcribe/pcm.ts';

/** The model's own shape (its config.json). */
const LAYERS = 6;
const HEADS = 8;
const HEAD_SIZE = 36;

export interface ModelFiles {
	runtime: ArrayBuffer;
	encoder: Uint8Array;
	decoder: Uint8Array;
	pieces: readonly string[];
}

type Tensors = Record<string, ort.Tensor>;

const parts = ['decoder.key', 'decoder.value', 'encoder.key', 'encoder.value'];
const LAYER_PARTS = Array.from({ length: LAYERS }, (_, layer) =>
	parts.map((part) => `${layer}.${part}`)
).flat();

const numbers = (values: number[]) =>
	new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, values.length]);

/** The piece the model finds likeliest to come next. */
function likeliest(logits: ort.Tensor): number {
	const scores = logits.data as Float32Array;
	const from = scores.length - logits.dims.at(-1)!;
	let best = from;
	for (let i = from + 1; i < scores.length; i++) if (scores[i]! > scores[best]!) best = i;
	return best - from;
}

export class SpeechModel {
	readonly #encoder: ort.InferenceSession;
	readonly #decoder: ort.InferenceSession;
	readonly #pieces: readonly string[];

	private constructor(
		encoder: ort.InferenceSession,
		decoder: ort.InferenceSession,
		pieces: readonly string[]
	) {
		this.#encoder = encoder;
		this.#decoder = decoder;
		this.#pieces = pieces;
	}

	static async open({ runtime, encoder, decoder, pieces }: ModelFiles): Promise<SpeechModel> {
		ort.env.wasm.numThreads = 1;
		ort.env.wasm.wasmBinary = runtime;
		const options = { executionProviders: ['wasm'] };
		// One after the other: the first starts the runtime both use.
		const first = await ort.InferenceSession.create(encoder, options);
		return new SpeechModel(first, await ort.InferenceSession.create(decoder, options), pieces);
	}

	/** The words in a line of speech, 16 kHz; empty when it hears none. */
	async write(pcm: Int16Array): Promise<string> {
		const sound = Float32Array.from(pcm, (sample) => sample / 32_768);
		const { last_hidden_state: heard } = await this.#encoder.run({
			input_values: new ort.Tensor('float32', sound, [1, sound.length])
		});
		const answer: number[] = [];
		let before: Tensors = Object.fromEntries(
			LAYER_PARTS.map((part) => [
				`past_key_values.${part}`,
				new ort.Tensor('float32', new Float32Array(0), [0, HEADS, 1, HEAD_SIZE])
			])
		);
		let last = START;
		for (let left = mostPieces(pcm.length / MODEL_RATE); left > 0; left--) {
			const first = last === START && !answer.length;
			const next = await this.#decoder.run({
				input_ids: numbers([last]),
				encoder_hidden_states: heard!,
				use_cache_branch: new ort.Tensor('bool', [!first], [1]),
				...before
			});
			last = likeliest(next.logits!);
			if (last === END) break;
			answer.push(last);
			// What it made of the speech itself stays as the first step left it.
			before = Object.fromEntries(
				LAYER_PARTS.map((part) => {
					const name = `past_key_values.${part}`;
					const kept = !first && part.includes('encoder');
					return [name, kept ? before[name]! : next[`present.${part}`]!];
				})
			);
		}
		return textOf(answer, this.#pieces);
	}
}
