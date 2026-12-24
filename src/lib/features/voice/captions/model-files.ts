/**
 * The files captions need on a device (Trevor, 2026-12-23: "We can make it an optional download
 * for ppl as well within the app"): the speech model (`npm run captions:model`) and the runtime
 * that runs it. Each device downloads them once, from our own site, and only if its owner asks.
 */

/**
 * The speech model that writes the captions, as the Transcript names it (Trevor, 2026-12-24: "we
 * may end up allowing different models"). Its makers call their next generation "v2"
 * (arxiv.org/abs/2602.12241), so this first one is version 1.
 */
export const MODEL = { folder: 'moonshine-tiny-en', name: 'Moonshine Tiny', version: 1 } as const;

/** Where a device keeps them: apart from each build's files, so an update leaves them alone. */
export const MODEL_CACHE = 'captions-model';

const at = (name: string) => `/captions/${MODEL.folder}/${name}.gz`;

export const ENCODER = at('encoder.onnx');
export const DECODER = at('decoder.onnx');
export const PIECES = at('pieces.json');

/** Each of the model's files, and its size in bytes; model-files.test.ts checks them. */
export const MODEL_FILES: Readonly<Record<string, number>> = {
	[ENCODER]: 5_490_766,
	[DECODER]: 14_927_989,
	[PIECES]: 121_082
};

/** The runtime's size, unpacked, and about what our host sends of it, compressed. */
export const RUNTIME_BYTES = 14_848_852;
export const RUNTIME_SENT = 3_200_000;

/** What a device downloads, in megabytes. */
export const DOWNLOAD_MB = Math.round(
	(Object.values(MODEL_FILES).reduce((sum, bytes) => sum + bytes, 0) + RUNTIME_SENT) / 1e6
);
