/**
 * Writes the lines this device hears as text (speech-model.ts), away from the page, so the game
 * never waits for it. One line at a time, in the order they came. Nothing it hears or writes
 * leaves the device.
 */
import { wholeWords, withNames } from '#lib/core/transcribe/model-text.ts';
import { MODEL_RATE } from '#lib/core/transcribe/pcm.ts';
import { DECODER, ENCODER, MODEL_CACHE, PIECES } from './model-files.ts';
import { SpeechModel } from './speech-model.ts';

/** A line someone said, and when, before it is text. */
export interface Said {
	id: string;
	speaker: string;
	startedAt: number;
	endedAt: number;
}

export type ToModel =
	| { type: 'open'; runtime: string }
	/** The names to spell right in the lines from here on. */
	| { type: 'names'; names: string[] }
	| { type: 'line'; said: Said; pcm: Int16Array };

export type FromModel =
	/** The text of a line; none when this device is too slow for all that is said. */
	| { type: 'text'; said: Said; text?: string }
	/** The model doesn't run here. */
	| { type: 'failed'; why: string };

/** The most speech that may wait, in seconds: past it the oldest lines are left out. */
const MOST_WAITING = 20;

const page = self as unknown as {
	postMessage(message: FromModel): void;
	onmessage: ((event: MessageEvent<ToModel>) => void) | null;
};

let names: string[] = [];
let waiting: { said: Said; pcm: Int16Array }[] = [];
let writer: Promise<{ model: SpeechModel; words: ReadonlySet<string> }> | undefined;
let busy = false;

async function kept(cache: Cache, path: string): Promise<Response> {
	const file = await cache.match(path);
	if (!file?.body) throw new Error(`${path} is not on this device`);
	return path.endsWith('.gz')
		? new Response(file.body.pipeThrough(new DecompressionStream('gzip')))
		: file;
}

async function open(runtime: string) {
	const cache = await caches.open(MODEL_CACHE);
	const bytes = async (path: string) => (await kept(cache, path)).arrayBuffer();
	const pieces = (await (await kept(cache, PIECES)).json()) as string[];
	const model = await SpeechModel.open({
		runtime: await bytes(runtime),
		encoder: new Uint8Array(await bytes(ENCODER)),
		decoder: new Uint8Array(await bytes(DECODER)),
		pieces
	});
	return { model, words: wholeWords(pieces) };
}

/** Leaves out the oldest lines while more waits than can be written in time to be of use. */
function dropLate(): void {
	let seconds = waiting.reduce((sum, { pcm }) => sum + pcm.length / MODEL_RATE, 0);
	while (seconds > MOST_WAITING && waiting.length > 1) {
		const [late, ...rest] = waiting;
		waiting = rest;
		seconds -= late!.pcm.length / MODEL_RATE;
		page.postMessage({ type: 'text', said: late!.said });
	}
}

async function writeAll(): Promise<void> {
	if (busy || !writer) return;
	busy = true;
	try {
		const { model, words } = await writer;
		while (waiting.length) {
			dropLate();
			const { said, pcm } = waiting.shift()!;
			const text = withNames(await model.write(pcm), names, words);
			page.postMessage({ type: 'text', said, text });
		}
	} catch (error) {
		page.postMessage({ type: 'failed', why: String(error) });
	}
	busy = false;
}

page.onmessage = ({ data }) => {
	if (data.type === 'open') writer = open(data.runtime);
	else if (data.type === 'names') names = data.names;
	else waiting.push(data);
	void writeAll();
};
