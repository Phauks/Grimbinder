import { describe, expect, it } from 'vitest';
import { keysFor, nextLocks, type CallLocks } from './call-locks.ts';

let made = 0;
const newKey = () => `key-${++made}`;
const sessions = { ann: 's1', bob: 's2', cat: 's3' };
const everyone = () => true;

const start = (may: Parameters<typeof nextLocks>[2] = everyone, locks: CallLocks = {}) =>
	nextLocks(locks, sessions, may, newKey);

describe('the keys to a call on the Storyteller’s computer', () => {
	it('go to who may hear or see each person, and no one else', () => {
		const { locks, changed } = start(
			(listener, speaker, kind) => kind === 'audio' && !(listener === 'cat' && speaker === 'ann')
		);
		expect(changed).toEqual(new Set(['ann', 'bob', 'cat']));
		expect(keysFor(locks, 'bob').from.ann).toEqual({
			audio: { id: 0, key: locks.ann.audio.key }
		});
		expect(keysFor(locks, 'cat').from.ann).toBeUndefined();
		expect(keysFor(locks, 'ann').own).toEqual({
			audio: { id: 0, key: locks.ann.audio.key },
			video: { id: 0, key: locks.ann.video.key },
			screen: { id: 0, key: locks.ann.screen.key }
		});
		expect(keysFor(locks, 'dan')).toEqual({ from: {} });
	});

	it('to a shared screen are apart from those to the camera', () => {
		const { locks } = start();
		const shared = start(
			(listener, speaker, kind) => kind !== 'screen' || (speaker === 'ann' && listener === 'bob'),
			locks
		);
		expect(shared.locks.ann.screen.for).toEqual(['bob']);
		expect(shared.locks.ann.video).toEqual(locks.ann.video);
		expect(keysFor(shared.locks, 'cat').from.ann).toEqual({
			audio: { id: 0, key: locks.ann.audio.key },
			video: { id: 0, key: locks.ann.video.key }
		});
	});

	it('stay while nothing changes', () => {
		const { locks } = start();
		const again = start(everyone, locks);
		expect(again.locks).toEqual(locks);
		expect(again.changed.size).toBe(0);
	});

	it('are new for a voice that someone may hear no longer, and again when they may', () => {
		const { locks } = start();
		const apart = start((listener, speaker) => !(listener === 'cat' && speaker === 'ann'), locks);
		expect(apart.locks.ann.audio).toMatchObject({ id: 1, for: ['bob'] });
		expect(apart.locks.ann.audio.key).not.toBe(locks.ann.audio.key);
		expect(apart.locks.bob).toEqual(locks.bob);
		expect(keysFor(apart.locks, 'cat').from.ann).toBeUndefined();
		const back = start(everyone, apart.locks);
		expect(back.locks.ann.audio.id).toBe(2);
		expect(back.locks.ann.audio.key).not.toBe(locks.ann.audio.key);
	});

	it('are new on a new connection, whose counter starts again', () => {
		const { locks } = start();
		const { locks: next, changed } = nextLocks(locks, { ann: 's9', bob: 's2' }, everyone, newKey);
		expect(next.ann.audio.key).not.toBe(locks.ann.audio.key);
		expect(next.cat).toBeUndefined();
		expect(changed).toEqual(new Set(['ann', 'bob', 'cat']));
	});

	it('go to a stream’s page for what it may show, which sends nothing itself', () => {
		const { locks } = start();
		const may = (listener: string, speaker: string, kind: string) =>
			listener !== 'page' || (speaker === 'ann' && kind === 'audio');
		const shown = nextLocks(locks, sessions, may, newKey, ['page']);
		expect(shown.changed).toEqual(new Set(['ann', 'bob', 'cat', 'page']));
		expect(shown.locks.page).toBeUndefined();
		expect(keysFor(shown.locks, 'page')).toEqual({
			from: { ann: { audio: { id: 1, key: shown.locks.ann.audio.key } } }
		});
		expect(shown.locks.bob).toEqual(locks.bob);
		// Gone: a new key without it.
		const gone = nextLocks(shown.locks, sessions, may, newKey);
		expect(gone.locks.ann.audio).toMatchObject({ id: 2, for: ['bob', 'cat'] });
		expect(keysFor(gone.locks, 'page')).toEqual({ from: {} });
	});

	it('count from 0 again after 255', () => {
		const { locks } = start();
		locks.ann.audio.id = 255;
		const { locks: next } = start((listener) => listener !== 'cat', locks);
		expect(next.ann.audio.id).toBe(0);
	});
});
