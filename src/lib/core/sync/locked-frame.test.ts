import { expect, it } from 'vitest';
import { frameKey, keyIdOf, LOCK_BYTES, lockFrame, unlockFrame } from './locked-frame.ts';

const hex = (byte: string) => byte.repeat(16);
const frame = new TextEncoder().encode('a voice').buffer as ArrayBuffer;

it('opens with its own key, and with no other', async () => {
	const key = await frameKey(hex('0a'));
	const locked = await lockFrame(frame, { id: 7, key }, 0, 1);
	expect(locked.byteLength).toBe(frame.byteLength + LOCK_BYTES);
	expect(keyIdOf(locked)).toBe(7);
	expect(await unlockFrame(locked, key)).toEqual(frame);
	expect(await unlockFrame(locked, await frameKey(hex('0b')))).toBeUndefined();
});

it('is never locked the same way twice', async () => {
	const key = { id: 1, key: await frameKey(hex('0a')) };
	const all = await Promise.all([
		lockFrame(frame, key, 0, 1),
		lockFrame(frame, key, 0, 2),
		lockFrame(frame, key, 1, 1)
	]);
	const inside = all.map((locked) => new Uint8Array(locked, 0, frame.byteLength).join());
	expect(new Set(inside).size).toBe(3);
});

it('does not open once changed, and an empty frame can be locked too', async () => {
	const key = await frameKey(hex('0a'));
	const locked = await lockFrame(frame, { id: 1, key }, 0, 1);
	new Uint8Array(locked)[0] ^= 1;
	expect(await unlockFrame(locked, key)).toBeUndefined();
	expect(keyIdOf(new ArrayBuffer(3))).toBeUndefined();
	const empty = await lockFrame(new ArrayBuffer(0), { id: 1, key }, 0, 2);
	expect((await unlockFrame(empty, key))?.byteLength).toBe(0);
});
