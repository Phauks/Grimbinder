import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hostRoom, ownHostKey, type StoredRoom } from './host-storage.ts';

const DAY = 24 * 60 * 60 * 1000;
const table = { kind: 'table' } as const;
const usual = (code: string, more: Partial<StoredRoom> = {}): StoredRoom => ({
	code,
	key: `key-${code}`,
	...more
});

beforeEach(() => {
	const kept = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => void kept.set(key, value),
		removeItem: (key: string) => void kept.delete(key)
	});
	return () => vi.unstubAllGlobals();
});

describe('the room of a game left half way', () => {
	it('is put by for another game, and comes back by its code', () => {
		hostRoom.write(usual('111111', { playing: table, seen: Date.now() - DAY }));
		expect(hostRoom.leaveUnfinished({ kind: 'party', id: 'x' })).toBe(true);
		expect(hostRoom.read()).toBeUndefined();
		// Still this device's to run.
		expect(ownHostKey('111111')).toEqual({ host: 'key-111111' });

		hostRoom.write(usual('222222', { playing: { kind: 'party', id: 'x' } }));
		expect(hostRoom.bringBack({ code: '111111' })).toBe(true);
		expect(hostRoom.read()).toMatchObject({ code: '111111', playing: table });
		// The one it took the place of waits in turn.
		expect(hostRoom.bringBack({ code: '222222' })).toBe(true);
		expect(hostRoom.read()?.code).toBe('222222');
		expect(hostRoom.bringBack({ code: '333333' })).toBe(false);
	});

	it('is kept beside a saved game, and comes back with it', () => {
		const playing = { kind: 'game', id: 'g1' } as const;
		hostRoom.write(usual('111111', { playing, seen: Date.now() - DAY }));
		expect(hostRoom.leaveUnfinished(playing)).toBe(false);
		expect(hostRoom.leaveUnfinished({ kind: 'game', id: 'g2' })).toBe(true);
		expect(hostRoom.bringBack({ gameId: 'g2' })).toBe(false);
		expect(hostRoom.bringBack({ gameId: 'g1' })).toBe(true);
		expect(hostRoom.read()?.code).toBe('111111');
	});

	it('goes on to the next game while its people are about', () => {
		hostRoom.write(usual('111111', { playing: table, seen: Date.now() }));
		expect(hostRoom.leaveUnfinished({ kind: 'party', id: 'x' })).toBe(false);
		expect(hostRoom.read()?.code).toBe('111111');
	});
});
