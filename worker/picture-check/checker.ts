/**
 * The free picture checker (Trevor, 2026-12-25: no "active cost for media scanning"): says how
 * likely a picture is sexual, with a small open model (scripts/picture-model.ts) that runs here,
 * so no picture is sent to another company. It knows nothing of violence, hate or known abuse
 * pictures, and it misses some, so reports stay as they are.
 *
 * It needs most of a Worker's 128 MB, so it has a Worker of its own (service.ts).
 */
import decodeJpeg, { init as initJpeg } from '@jsquash/jpeg/decode';
import jpegWasm from '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm';
import decodePng, { init as initPng } from '@jsquash/png/decode';
// @ts-expect-error Its own types say what is inside it, not the module Workers import.
import pngWasm from '@jsquash/png/codec/pkg/squoosh_png_bg.wasm';
import decodeWebp, { init as initWebp } from '@jsquash/webp/decode';
import webpWasm from '@jsquash/webp/codec/dec/webp_dec.wasm';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import tensorWasm from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm';
import { loadGraphModel, type GraphModel } from '@tensorflow/tfjs-converter';
import * as tf from '@tensorflow/tfjs-core';
import weights from './model/model.bin';
import description from './model/model.json';
import { MODEL_SIDE, shrink, type Pixels } from './shrink.ts';
import { pictureHead } from './size.ts';

/** What the model answers, in its order; each from 0 to 1, and together 1. */
const KINDS = ['drawing', 'hentai', 'neutral', 'porn', 'sexy'] as const;
type Kind = (typeof KINDS)[number];

/** From here up a picture is held; 4 of 740 harmless ones were. */
const HELD_FROM = 0.5;

export interface Checked {
	/** Whether it should wait for a person to look at it. */
	held: boolean;
	kinds: Record<Kind, number>;
}

/** Starts TensorFlow.js where there is no page: it is handed the code it would fetch. */
async function startTensors(): Promise<void> {
	tf.env().setPlatform('worker', {
		// Asked only for the .wasm, which `instantiate` below has already.
		fetch: async () => new Response(new Uint8Array(8)),
		now: () => Date.now(),
		encode: (text) => new TextEncoder().encode(text),
		decode: (bytes) => new TextDecoder().decode(bytes),
		isTypedArray: (value): value is Float32Array | Int32Array | Uint8Array | Uint8ClampedArray =>
			ArrayBuffer.isView(value) && !(value instanceof DataView)
	});
	tf.env().set('WASM_HAS_SIMD_SUPPORT', true);
	tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
	setWasmPaths('https://none.invalid/', true);
	// Workers run only .wasm that was deployed with them, never bytes.
	const instantiate = WebAssembly.instantiate;
	WebAssembly.instantiate = (async (_bytes: unknown, imports: WebAssembly.Imports) => ({
		module: tensorWasm,
		instance: await instantiate(tensorWasm, imports)
	})) as unknown as typeof instantiate;
	try {
		if (!(await tf.setBackend('wasm'))) throw new Error('The picture checker did not start');
	} finally {
		WebAssembly.instantiate = instantiate;
	}
}

async function start(): Promise<GraphModel> {
	await Promise.all([
		initJpeg(jpegWasm),
		initPng(pngWasm as WebAssembly.Module),
		initWebp(webpWasm)
	]);
	await startTensors();
	const { modelTopology, weightsManifest, format } = description;
	const weightSpecs = (weightsManifest as tf.io.WeightsManifestConfig).flatMap(
		(group) => group.weights
	);
	return loadGraphModel({
		load: async () => ({ modelTopology, weightSpecs, weightData: weights, format })
	});
}

let started: Promise<GraphModel> | undefined;

const DECODERS = { jpeg: decodeJpeg, png: decodePng, webp: decodeWebp };
/** The most pixels unpacked, four bytes each; the app's own largest is 1920 by 1920. */
const MAX_PIXELS = 4_000_000;

/** The picture's pixels; undefined when it is none we read, too large to unpack, or broken. */
async function decoded(bytes: ArrayBuffer): Promise<Pixels | undefined> {
	const head = pictureHead(bytes);
	if (!head || head.width * head.height > MAX_PIXELS) return undefined;
	try {
		return await DECODERS[head.kind](bytes);
	} catch {
		return undefined;
	}
}

async function check(bytes: ArrayBuffer): Promise<Checked | undefined> {
	started ??= start();
	const model = await started;
	const picture = await decoded(bytes);
	if (!picture) return undefined;
	const pixels = tf.tensor4d(shrink(picture), [1, MODEL_SIDE, MODEL_SIDE, 3]);
	const answer = model.predict(pixels) as tf.Tensor;
	const chances = await answer.data();
	tf.dispose([pixels, answer]);
	const kinds = Object.fromEntries(
		KINDS.map((kind, at) => [kind, chances[at]])
	) as Checked['kinds'];
	return { held: kinds.porn + kinds.hentai >= HELD_FROM, kinds };
}

let last: Promise<unknown> = Promise.resolve();

/**
 * Undefined when it can't be read. One at a time, whoever asks, so two large pictures are never
 * unpacked together.
 */
export function checkPicture(bytes: ArrayBuffer): Promise<Checked | undefined> {
	const checked = last.then(() => check(bytes));
	last = checked.catch(() => undefined);
	return checked;
}
