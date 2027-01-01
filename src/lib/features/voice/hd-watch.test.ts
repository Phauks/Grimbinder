import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { STRAIN_MS } from '#lib/core/sync/hd-strain.ts';
import { HdWatch } from './hd-watch.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A sender that spends `share` of its time making pictures. */
function busy(share: () => number, chip = false) {
	let spent = 0;
	const getStats = vi.fn(async () => {
		spent += (share() * STRAIN_MS) / 1000;
		return new Map([
			['out', { type: 'outbound-rtp', totalEncodeTime: spent, powerEfficientEncoder: chip }]
		]) as never;
	});
	return { getStats };
}
const looks = (n: number) => vi.advanceTimersByTimeAsync(n * STRAIN_MS);

it('says a device is strained once it stays so, not for one busy moment', async () => {
	let share = 0.9;
	const strained = vi.fn();
	const watch = new HdWatch({ strained, easy: () => {} });
	watch.follow(busy(() => share));
	await looks(3);
	share = 0.2;
	await looks(2);
	share = 0.9;
	await looks(2);
	expect(strained).not.toHaveBeenCalled();
	await looks(1);
	expect(strained).toHaveBeenCalledOnce();
	watch.follow(undefined);
});

it('says once that a device has room for more, and starts over at the next size', async () => {
	const easy = vi.fn();
	const watch = new HdWatch({ strained: () => {}, easy });
	const sender = busy(() => 0.1);
	watch.follow(sender, 720);
	await looks(6);
	expect(easy).toHaveBeenCalledOnce();
	watch.follow(sender, 1080);
	await looks(2);
	expect(easy).toHaveBeenCalledOnce();
	watch.follow(undefined);
});

it('leaves a video chip alone while its pictures come out as fast as they go in', async () => {
	let share = 1.4;
	const strained = vi.fn();
	const watch = new HdWatch({ strained, easy: () => {} });
	watch.follow(
		busy(() => share, true),
		720
	);
	await looks(6);
	expect(strained).not.toHaveBeenCalled();
	// Falling behind, it fills up.
	share = 15;
	await looks(3);
	expect(strained).toHaveBeenCalledOnce();
	watch.follow(undefined);
});

it('gives up 1080 lines on a connection that stays too slow for them, never 720', async () => {
	const report = [{ type: 'outbound-rtp', qualityLimitationReason: 'bandwidth' }];
	const sender = { getStats: async () => new Map([['out', report[0]]]) as never };
	const strained = vi.fn();
	const watch = new HdWatch({ strained, easy: () => {} });
	watch.follow(sender, 720);
	await looks(10);
	expect(strained).not.toHaveBeenCalled();
	watch.follow(sender, 1080);
	await looks(6);
	expect(strained).toHaveBeenCalledOnce();
	watch.follow(undefined);
});

it('looks no more once nothing is sent in HD', async () => {
	const sender = busy(() => 0.9);
	const watch = new HdWatch({ strained: () => {}, easy: () => {} });
	watch.follow(sender);
	await looks(1);
	watch.follow(undefined);
	await looks(5);
	expect(sender.getStats).toHaveBeenCalledOnce();
});
