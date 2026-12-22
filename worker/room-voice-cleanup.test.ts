import { describe, expect, it, vi } from 'vitest';
import { closeRetiredSessions } from './room-voice-cleanup.ts';

describe('retired SFU session cleanup', () => {
	it('closes independent sessions concurrently and retains only failed mids', async () => {
		let active = 0;
		let peak = 0;
		const close = vi.fn(async (sessionId: string, mids: string[]) => {
			active += 1;
			peak = Math.max(peak, active);
			await Promise.resolve();
			active -= 1;
			return { failed: sessionId === 'session-a' ? [mids[1]] : [] };
		});

		const result = await closeRetiredSessions(
			{ 'session-a': ['a1', 'a2'], 'session-b': ['b1'], 'session-empty': [] },
			close
		);

		expect(peak).toBe(2);
		expect(close).toHaveBeenCalledTimes(2);
		expect(result).toEqual({
			retiring: { 'session-a': ['a2'] },
			failed: true
		});
	});

	it('retains all mids when a close request fails ambiguously', async () => {
		const onError = vi.fn();
		const result = await closeRetiredSessions(
			{ 'session-a': ['a1', 'a2'], 'session-b': ['b1'] },
			async (sessionId) => {
				if (sessionId === 'session-a') throw new Error('response lost');
				return { failed: [] };
			},
			onError
		);

		expect(result).toEqual({ retiring: { 'session-a': ['a1', 'a2'] }, failed: true });
		expect(onError).toHaveBeenCalledTimes(1);
		expect(onError).toHaveBeenCalledWith('session-a', expect.any(Error));
	});

	it('clears the retry set when every session closes', async () => {
		await expect(
			closeRetiredSessions({ 'session-a': ['a1'] }, async () => ({ failed: [] }))
		).resolves.toEqual({ retiring: {}, failed: false });
	});
});
