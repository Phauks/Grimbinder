import { afterEach, describe, expect, it, vi } from 'vitest';
import { noteCleanupRetry, notePullCleanupRetry } from './room-transcribe.ts';

function fakeRoomStorage(legacyAlarm: number | null = null) {
	const values = new Map<string, unknown>();
	let alarm = legacyAlarm;
	const ctx = {
		storage: {
			get: async <T>(key: string) => values.get(key) as T | undefined,
			put: async (key: string, value: unknown) => {
				values.set(key, value);
			},
			delete: async (key: string) => values.delete(key),
			getAlarm: async () => alarm,
			setAlarm: async (at: number) => {
				alarm = at;
			},
			deleteAlarm: async () => {
				alarm = null;
			}
		}
	} as unknown as Parameters<typeof noteCleanupRetry>[0];
	return { ctx, values, alarm: () => alarm };
}

describe('durable transcription cleanup retries', () => {
	afterEach(() => vi.useRealTimers());

	it('preserves a legacy room-expiry alarm when adding a cleanup retry', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-22T00:00:00Z'));
		const now = Date.now();
		const roomExpiry = now + 60_000;
		const storage = fakeRoomStorage(roomExpiry);

		await noteCleanupRetry(storage.ctx, true);

		expect(storage.values.get('room-idle-at')).toBe(roomExpiry);
		expect(storage.values.get('voice-transcribe-retry-at')).toBe(now + 30_000);
		expect(storage.alarm()).toBe(now + 30_000);
	});

	it('restores room expiry when the pending cleanup retry is cleared', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-22T00:00:00Z'));
		const roomExpiry = Date.now() + 60_000;
		const storage = fakeRoomStorage(roomExpiry);

		await noteCleanupRetry(storage.ctx, true);
		await noteCleanupRetry(storage.ctx, false);

		expect(storage.values.has('voice-transcribe-retry-at')).toBe(false);
		expect(storage.values.has('voice-transcribe-retry-attempts')).toBe(false);
		expect(storage.alarm()).toBe(roomExpiry);
	});

	it('does not accelerate the backoff when repeated syncs still fail', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-22T00:00:00Z'));
		const storage = fakeRoomStorage();

		await noteCleanupRetry(storage.ctx, true);
		const firstRetry = storage.values.get('voice-transcribe-retry-at');
		await noteCleanupRetry(storage.ctx, true);

		expect(storage.values.get('voice-transcribe-retry-at')).toBe(firstRetry);
		expect(storage.values.get('voice-transcribe-retry-attempts')).toBe(1);
	});

	it('increases the delay after the scheduled retry has elapsed', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-22T00:00:00Z'));
		const storage = fakeRoomStorage();

		await noteCleanupRetry(storage.ctx, true);
		vi.advanceTimersByTime(30_000);
		await noteCleanupRetry(storage.ctx, true);

		expect(storage.values.get('voice-transcribe-retry-attempts')).toBe(2);
		expect(storage.values.get('voice-transcribe-retry-at')).toBe(Date.now() + 60_000);
	});
	it('keeps the room alarm scheduled for pull cleanup independently of adapter cleanup', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-22T00:00:00Z'));
		const storage = fakeRoomStorage();
		await notePullCleanupRetry(storage.ctx, true);
		expect(storage.values.get('voice-pull-retry-at')).toBe(Date.now() + 30_000);
		expect(storage.alarm()).toBe(Date.now() + 30_000);
		await noteCleanupRetry(storage.ctx, true);
		expect(storage.values.get('voice-pull-retry-at')).toBe(Date.now() + 30_000);
		expect(storage.values.get('voice-transcribe-retry-at')).toBe(Date.now() + 30_000);
	});

});
