import { describe, expect, it } from 'vitest';
import {
	GRACE_MS,
	MAX_REJOIN_DELAY_MS,
	opensAgain,
	quickStops,
	recover,
	rejoinDelay,
	type CallCondition
} from './call-recovery.ts';

const inCall: CallCondition = { wanted: true, connection: 'connected', online: true };

describe('recover', () => {
	it('does nothing for a phone that is not in the call', () => {
		const out: CallCondition = { wanted: false, connection: undefined, online: true };
		expect(recover({ type: 'socket-back' }, out)).toBe('none');
		expect(recover({ type: 'connection', state: 'failed' }, out)).toBe('none');
		expect(recover({ type: 'grace-over' }, out)).toBe('none');
	});

	it('joins again when the room socket comes back, since the room dropped the session', () => {
		expect(recover({ type: 'socket-back' }, inCall)).toBe('rejoin');
	});

	it('joins again when its connection is full, though it works', () => {
		expect(recover({ type: 'connection-full' }, inCall)).toBe('rejoin');
	});

	it('gives a disconnected connection time, then joins again if it is still down', () => {
		expect(recover({ type: 'connection', state: 'disconnected' }, inCall)).toBe('wait');
		const down: CallCondition = { ...inCall, connection: 'disconnected' };
		expect(recover({ type: 'grace-over' }, down)).toBe('rejoin');
		expect(recover({ type: 'grace-over' }, inCall)).toBe('none');
		expect(GRACE_MS).toBeGreaterThan(0);
	});

	it('joins again at once when the connection fails, but waits while offline', () => {
		const failed: CallCondition = { ...inCall, connection: 'failed' };
		expect(recover({ type: 'connection', state: 'failed' }, failed)).toBe('rejoin');
		const offline = { ...failed, online: false };
		expect(recover({ type: 'connection', state: 'failed' }, offline)).toBe('wait');
		expect(recover({ type: 'grace-over' }, offline)).toBe('wait');
	});

	it('settles once connected again', () => {
		expect(recover({ type: 'connection', state: 'connected' }, inCall)).toBe('settled');
	});

	it('watches a connected call after a network change', () => {
		expect(recover({ type: 'network' }, inCall)).toBe('wait');
		const joining: CallCondition = { ...inCall, connection: 'connecting' };
		expect(recover({ type: 'network' }, joining)).toBe('none');
	});

	it('checks the microphone and camera when the app is shown again', () => {
		expect(recover({ type: 'shown' }, inCall)).toBe('check-media');
	});
});

describe('rejoinDelay', () => {
	it('tries at once, then backs off to a limit', () => {
		expect([0, 1, 2, 3, 4, 5, 6, 20].map(rejoinDelay)).toEqual([
			0,
			1000,
			2000,
			4000,
			8000,
			MAX_REJOIN_DELAY_MS,
			MAX_REJOIN_DELAY_MS,
			MAX_REJOIN_DELAY_MS
		]);
	});
});

describe('a microphone or camera the system stops', () => {
	it('is opened again, unless it stops at once each time', () => {
		let stops = 0;
		const opened = [100, 100, 100, 100].map((ms) => opensAgain((stops = quickStops(stops, ms))));
		expect(opened).toEqual([true, true, true, false]);
	});

	it('starts afresh once one has lasted', () => {
		expect(quickStops(3, 60_000)).toBe(0);
	});
});
