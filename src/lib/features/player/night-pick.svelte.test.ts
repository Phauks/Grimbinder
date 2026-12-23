import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
import { NightPick } from './night-pick.svelte.ts';

/** A player the Storyteller has asked to choose, or not (`info` undefined). */
function pickOf(info: unknown) {
	const player = { view: { nightInfo: info } } as unknown as RoomPlayer;
	return { player, pick: new NightPick(() => player) };
}

const ask = { id: 'q1', kind: 'ask', count: 2 };

describe('choosing players on their own grim, as the Storyteller asked (M161)', () => {
	it('takes taps in order, and lets a tapped seat go', () => {
		const { pick } = pickOf(ask);
		expect(pick.tap('a')).toBe(true);
		pick.tap('b');
		expect(pick.seats).toEqual(['a', 'b']);
		pick.tap('a');
		expect(pick.seats).toEqual(['b']);
	});

	it('drops the oldest when one too many is tapped', () => {
		const { pick } = pickOf(ask);
		for (const s of ['a', 'b', 'c']) pick.tap(s);
		expect(pick.seats).toEqual(['b', 'c']);
	});

	it('leaves a tap to the grim while nothing is asked', () => {
		for (const info of [undefined, { id: 'c1', kind: 'card' }]) {
			const { pick } = pickOf(info);
			expect(pick.tap('a')).toBe(false);
			expect(pick.seats).toEqual([]);
		}
	});

	it('starts empty for the next question', () => {
		const { player, pick } = pickOf(ask);
		pick.tap('a');
		(player as unknown as { view: object }).view = { nightInfo: { ...ask, id: 'q2' } };
		expect(pick.seats).toEqual([]);
	});
});
