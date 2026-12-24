import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { STRAIN_MS } from '#lib/core/sync/hd-strain.ts';
import { HdWatch } from './hd-watch.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A sender that spends `share` of its time making pictures. */
function busy(share: () => number) {
	let spent = 0;
	const getStats = vi.fn(async () => {
		spent += (share() * STRAIN_MS) / 1000;
		return new Map([['out', { type: 'outbound-rtp', totalEncodeTime: spent }]]) as never;
	});
	return { getStats };
}
const looks = (n: number) => vi.advanceTimersByTimeAsync(n * STRAIN_MS);

it('says a device is strained once it stays so, not for one busy moment', async () => {
	let share = 0.9;
	const strained = vi.fn();
	const watch = new HdWatch(strained);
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

it('looks no more once nothing is sent in HD', async () => {
	const sender = busy(() => 0.9);
	const watch = new HdWatch(() => {});
	watch.follow(sender);
	await looks(1);
	watch.follow(undefined);
	await looks(5);
	expect(sender.getStats).toHaveBeenCalledOnce();
});
