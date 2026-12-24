/**
 * Writes the captions' speech model to `static/captions/<MODEL.folder>/`: Moonshine Tiny for
 * English (MIT, Useful Sensors; github.com/moonshine-ai/moonshine), as onnx-community made it
 * for browsers. The app serves it itself, so no device asks another site for it, and each file
 * is gzipped, which our host doesn't do for this kind of file. Its list of word pieces is kept
 * without what only a trainer needs.
 *
 * A new model goes in a new folder, so a device never mixes two, with its name and version there.
 *
 * Usage: npm run captions:model
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { MODEL } from '../src/lib/features/voice/captions/model-files.ts';

const FROM =
	'https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/a6da1241cd305dcd64eab1edbd615f2bb9aabb95';
const FILES = {
	encoder: {
		from: 'onnx/encoder_model_quantized.onnx',
		sha256: 'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a'
	},
	decoder: {
		from: 'onnx/decoder_model_merged_quantized.onnx',
		sha256: 'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367'
	},
	pieces: {
		from: 'tokenizer.json',
		sha256: '7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f'
	}
};

async function fetched({ from, sha256 }: { from: string; sha256: string }): Promise<Buffer> {
	const response = await fetch(`${FROM}/${from}`);
	if (!response.ok) throw new Error(`${from}: ${response.status}`);
	const bytes = Buffer.from(await response.arrayBuffer());
	const got = createHash('sha256').update(bytes).digest('hex');
	if (got !== sha256) throw new Error(`${from}: its contents changed (${got})`);
	return bytes;
}

/** The model's word pieces, each at its number. */
function piecesOf(tokenizer: Buffer): string[] {
	const { model } = JSON.parse(tokenizer.toString('utf8')) as {
		model: { vocab: Record<string, number> };
	};
	const pieces: string[] = [];
	for (const [piece, id] of Object.entries(model.vocab)) pieces[id] = piece;
	return pieces;
}

const folder = path.join(import.meta.dirname, '..', 'static', 'captions', MODEL.folder);
mkdirSync(folder, { recursive: true });
const write = (name: string, bytes: Buffer | string) => {
	const packed = gzipSync(bytes, { level: 9 });
	writeFileSync(path.join(folder, `${name}.gz`), packed);
	console.log(`${name}: ${packed.length} bytes`);
};
write('encoder.onnx', await fetched(FILES.encoder));
write('decoder.onnx', await fetched(FILES.decoder));
write('pieces.json', JSON.stringify(piecesOf(await fetched(FILES.pieces))));
