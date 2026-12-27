/**
 * Who can open whose voice and camera while a program on the Storyteller's own computer carries
 * the call (plan M197): each device locks what it sends (locked-frame.ts), and the room gives the
 * key only to the devices that may hear or see it now. So the Storyteller can't listen to a
 * private talk by changing the program, and neither can anyone else whose computer it is.
 *
 * A key is new whenever who may use it changes: someone who may hear no longer can't open what is
 * said from then on, and someone who may now can't open what was said before.
 */
import type { MediaKind } from './room-voice.ts';
import { SCREEN } from './room-voice-pulls.ts';

/** What has a key of its own: who may see a shared screen isn't always who may see a camera. */
export type LockKind = MediaKind | typeof SCREEN;

export interface CallKey {
	/** Which key a frame needs, from 0 to 255 and round again. */
	id: number;
	key: string;
}

/** One speaker's voice, camera or shared screen: its key, the connection it is for, and who may open it. */
export interface CallLock extends CallKey {
	session: string;
	for: string[];
}

/** Every lock in the call, by speaker id. */
export type CallLocks = Record<string, Record<LockKind, CallLock>>;

/** What one device is told: the keys for what it sends, and for what it may hear and see. */
export interface DeviceKeys {
	own?: Record<LockKind, CallKey>;
	from: Record<string, Partial<Record<LockKind, CallKey>>>;
}

const KINDS: readonly LockKind[] = ['audio', 'video', SCREEN];

const same = (a: readonly string[], b: readonly string[]) =>
	a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * The locks for the call as it is now: `sessions` are the connections by speaker, `may` says
 * whether `listener` may hear or see `speaker`. `pages` only receive, as a stream's page does.
 * `changed` are the devices, and pages, to tell their keys.
 */
export function nextLocks(
	locks: CallLocks,
	sessions: Readonly<Record<string, string>>,
	may: (listener: string, speaker: string, kind: LockKind) => boolean,
	newKey: () => string,
	pages: readonly string[] = []
): { locks: CallLocks; changed: Set<string> } {
	const speakers = Object.keys(sessions);
	const next: CallLocks = {};
	const changed = new Set<string>();
	for (const speaker of speakers) {
		const session = sessions[speaker];
		const lockFor = (kind: LockKind): CallLock => {
			const listeners = [...speakers, ...pages]
				.filter((id) => id !== speaker && may(id, speaker, kind))
				.sort();
			const before = locks[speaker]?.[kind];
			if (before?.session === session && same(before.for, listeners)) return before;
			for (const id of [speaker, ...listeners, ...(before?.for ?? [])]) changed.add(id);
			const id = ((before?.id ?? -1) + 1) % 256;
			return { id, key: newKey(), session, for: listeners };
		};
		next[speaker] = { audio: lockFor('audio'), video: lockFor('video'), screen: lockFor(SCREEN) };
	}
	return { locks: next, changed };
}

/** The keys `device` may have now, and nothing of who else has them. */
export function keysFor(locks: CallLocks, device: string): DeviceKeys {
	const only = ({ id, key }: CallLock): CallKey => ({ id, key });
	const from: DeviceKeys['from'] = {};
	for (const [speaker, lock] of Object.entries(locks))
		for (const kind of KINDS)
			if (lock[kind].for.includes(device))
				from[speaker] = { ...from[speaker], [kind]: only(lock[kind]) };
	const own = locks[device];
	return {
		...(own && {
			own: { audio: only(own.audio), video: only(own.video), screen: only(own.screen) }
		}),
		from
	};
}
