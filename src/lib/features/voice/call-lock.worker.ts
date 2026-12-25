/**
 * Locks what this device sends and opens what it receives, away from the page, while a program on
 * the Storyteller's own computer carries the call (core/sync/call-locks.ts). A frame it has no key
 * for is dropped, on its way out as well: nothing ever leaves unlocked.
 */
import type { DeviceKeys } from '#lib/core/sync/call-locks.ts';
import { frameKey, keyIdOf, lockFrame, unlockFrame } from '#lib/core/sync/locked-frame.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';

/** What one sender or receiver does: `stream` is the sender's number, `speaker` whose it receives. */
export type LockJob =
	| { way: 'lock'; kind: MediaKind; stream: number }
	| { way: 'open'; kind: MediaKind; speaker: string };

type Key = { id: number; key: CryptoKey };

/**
 * A new key is used this long after it came, so the others have it by then: they are told in the
 * same moment, but over connections of their own.
 */
const SETTLE_MS = 300;
/** How often a picture that can't be opened asks for a whole new one. */
const ASK_AGAIN_MS = 1000;

const own = new Map<MediaKind, Key>();
/** By speaker and kind: the key now, after the one before it, which frames on their way still use. */
const theirs = new Map<string, Key[]>();
const slot = (speaker: string, kind: MediaKind) => `${kind} ${speaker}`;

async function take({ own: mine, from }: DeviceKeys): Promise<void> {
	const made = async ({ id, key }: { id: number; key: string }) => ({
		id,
		key: await frameKey(key)
	});
	const next = new Map<string, Key>();
	for (const [speaker, kinds] of Object.entries(from))
		for (const [kind, key] of Object.entries(kinds))
			next.set(slot(speaker, kind as MediaKind), await made(key));
	for (const at of theirs.keys()) if (!next.has(at)) theirs.delete(at);
	for (const [at, key] of next) {
		const before = (theirs.get(at) ?? []).filter(({ id }) => id !== key.id);
		theirs.set(at, [...before.slice(-1), key]);
	}
	if (!mine) return;
	const keys = [
		['audio', await made(mine.audio)],
		['video', await made(mine.video)]
	] as const;
	setTimeout(() => {
		for (const [kind, key] of keys) own.set(kind, key);
	}, SETTLE_MS);
}

/** One set of keys at a time, in the order they came. */
let taken = Promise.resolve();

type Frame = { data: ArrayBuffer };
interface Transformer {
	options: LockJob;
	readable: ReadableStream<Frame>;
	writable: WritableStream<Frame>;
	sendKeyFrameRequest?(): Promise<void>;
}
const scope = self as unknown as {
	onmessage: ((event: MessageEvent<DeviceKeys>) => void) | null;
	onrtctransform: ((event: { transformer: Transformer }) => void) | null;
};

scope.onmessage = ({ data }) => {
	taken = taken.then(() => take(data)).catch((error: unknown) => console.error('call lock', error));
};

scope.onrtctransform = ({ transformer }) => {
	const job = transformer.options;
	let count = 0;
	let asked = 0;

	async function change({ data }: Frame): Promise<ArrayBuffer | undefined> {
		if (job.way === 'lock') {
			const key = own.get(job.kind);
			return key && lockFrame(data, key, job.stream, count++);
		}
		const id = keyIdOf(data);
		const key = theirs.get(slot(job.speaker, job.kind))?.findLast((known) => known.id === id);
		const opened = key && (await unlockFrame(data, key.key));
		if (!opened && job.kind === 'video' && Date.now() - asked > ASK_AGAIN_MS) {
			asked = Date.now();
			transformer.sendKeyFrameRequest?.().catch(() => {});
		}
		return opened;
	}

	void transformer.readable
		.pipeThrough(
			new TransformStream<Frame, Frame>({
				async transform(frame, out) {
					const data = await change(frame);
					if (!data) return;
					frame.data = data;
					out.enqueue(frame);
				}
			})
		)
		.pipeTo(transformer.writable)
		// It ends with the connection.
		.catch(() => {});
};
