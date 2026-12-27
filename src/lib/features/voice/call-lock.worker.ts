/**
 * Locks what this device sends and opens what it receives, away from the page, while a program on
 * the Storyteller's own computer carries the call (core/sync/call-locks.ts). A frame it has no key
 * for is dropped, on its way out as well: nothing ever leaves unlocked.
 */
import type { DeviceKeys, LockKind } from '#lib/core/sync/call-locks.ts';
import { frameKey, keyIdOf, lockFrame, unlockFrame } from '#lib/core/sync/locked-frame.ts';

/** What one sender or receiver does: `stream` is the sender's number, `speaker` whose it receives. */
export type LockJob =
	| { way: 'lock'; kind: LockKind; stream: number }
	| { way: 'open'; kind: LockKind; speaker: string };

type Key = { id: number; key: CryptoKey };

/**
 * A new key is used this long after it came, so the others have it by then: they are told in the
 * same moment, but over connections of their own.
 */
const SETTLE_MS = 300;
/** How often a picture that can't be opened asks for a whole new one. */
const ASK_AGAIN_MS = 1000;

const own = new Map<LockKind, Key>();
/** By speaker and kind: the key now, after the one before it, which frames on their way still use. */
const theirs = new Map<string, Key[]>();
const slot = (speaker: string, kind: LockKind) => `${kind} ${speaker}`;

async function take({ own: mine, from }: DeviceKeys): Promise<void> {
	const made = async ({ id, key }: { id: number; key: string }) => ({
		id,
		key: await frameKey(key)
	});
	const next = new Map<string, Key>();
	for (const [speaker, kinds] of Object.entries(from))
		for (const [kind, key] of Object.entries(kinds))
			next.set(slot(speaker, kind as LockKind), await made(key));
	for (const at of theirs.keys()) if (!next.has(at)) theirs.delete(at);
	for (const [at, key] of next) {
		const before = (theirs.get(at) ?? []).filter(({ id }) => id !== key.id);
		theirs.set(at, [...before.slice(-1), key]);
	}
	if (!mine) return;
	const keys = [
		['audio', await made(mine.audio)],
		['video', await made(mine.video)],
		['screen', await made(mine.screen)]
	] as const;
	setTimeout(() => {
		for (const [kind, key] of keys) own.set(kind, key);
	}, SETTLE_MS);
}

/** One set of keys at a time, in the order they came. */
let taken = Promise.resolve();

type Frame = { data: ArrayBuffer };
interface Frames {
	readable: ReadableStream<Frame>;
	writable: WritableStream<Frame>;
}
/** A receiver's frames, from a browser that has only the older way (CallLock.opens). */
export interface OldWork extends Frames {
	job: LockJob;
}
interface Transformer extends Frames {
	options: LockJob;
	sendKeyFrameRequest?(): Promise<void>;
}
const scope = self as unknown as {
	onmessage: ((event: MessageEvent<DeviceKeys | OldWork>) => void) | null;
	onrtctransform: ((event: { transformer: Transformer }) => void) | null;
};

scope.onmessage = ({ data }) => {
	if ('job' in data) return work(data.job, data);
	taken = taken.then(() => take(data)).catch((error: unknown) => console.error('call lock', error));
};

scope.onrtctransform = ({ transformer }) => work(transformer.options, transformer);

function work(job: LockJob, frames: Frames & Partial<Transformer>): void {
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
			// Without it (the older way), the picture's own decoder asks.
			frames.sendKeyFrameRequest?.().catch(() => {});
		}
		return opened;
	}

	void frames.readable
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
		.pipeTo(frames.writable)
		// It ends with the connection.
		.catch(() => {});
}
