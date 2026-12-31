import { describe, expect, it } from 'vitest';
import {
	SIDEBAR,
	fitArrangement,
	isUsual,
	movePanel,
	readArrangement,
	roomToMove,
	spotsFor,
	usualArrangement,
	type Arrangement
} from './arrangement.ts';

type View = 'chat' | 'notes' | 'night';
const usual = usualArrangement<View>();
const chatLeft: Arrangement<View> = { left: [['chat']], right: [[SIDEBAR]] };
/** Common laptops' widths, in rem at the usual text size. */
const [SMALL, LAPTOP, WIDE] = [1024 / 16, 1440 / 16, 1920 / 16];

describe('moving a panel', () => {
	it('needs a laptop or a tablet on its side', () => {
		expect([800 / 16, 900 / 16, SMALL, LAPTOP].map(roomToMove)).toEqual([false, false, true, true]);
	});

	it('takes a view out to a column by the board, on either side', () => {
		expect(movePanel(usual, 'chat', { kind: 'side', side: 'left' })).toEqual(chatLeft);
		expect(movePanel(usual, 'chat', { kind: 'side', side: 'right' })).toEqual({
			left: [],
			right: [['chat'], [SIDEBAR]]
		});
	});

	it('puts a new column inside the ones already there', () => {
		expect(movePanel(chatLeft, 'notes', { kind: 'side', side: 'left' }).left).toEqual([
			['chat'],
			['notes']
		]);
	});

	it('shares a column, over or under the panel in it', () => {
		expect(movePanel(usual, 'chat', { kind: 'over', panel: SIDEBAR }).right).toEqual([
			['chat', SIDEBAR]
		]);
		expect(movePanel(chatLeft, 'notes', { kind: 'under', panel: 'chat' }).left).toEqual([
			['chat', 'notes']
		]);
	});

	it('swaps two panels that share a column', () => {
		const shared = movePanel(usual, 'chat', { kind: 'under', panel: SIDEBAR });
		expect(movePanel(shared, 'chat', { kind: 'over', panel: SIDEBAR }).right).toEqual([
			['chat', SIDEBAR]
		]);
	});

	it('leaves a full column as it is', () => {
		const full: Arrangement<View> = { left: [['chat', 'notes']], right: [[SIDEBAR]] };
		expect(movePanel(full, 'night', { kind: 'under', panel: 'chat' })).toBe(full);
	});

	it('puts a view back in the sidebar, and its empty column goes', () => {
		expect(isUsual(movePanel(chatLeft, 'chat', { kind: 'inside' }))).toBe(true);
		expect(movePanel(usual, SIDEBAR, { kind: 'inside' })).toBe(usual);
	});

	it('moves the sidebar itself', () => {
		expect(movePanel(usual, SIDEBAR, { kind: 'side', side: 'left' })).toEqual({
			left: [[SIDEBAR]],
			right: []
		});
	});
});

describe('fitting the screen', () => {
	it('shows one more column on a laptop, and two on a wide screen', () => {
		const two = movePanel(chatLeft, 'notes', { kind: 'side', side: 'right' });
		expect(fitArrangement(chatLeft, LAPTOP)).toEqual(chatLeft);
		expect(fitArrangement(two, LAPTOP)).toEqual(chatLeft);
		expect(fitArrangement(two, WIDE)).toEqual(two);
	});

	it('keeps the sidebar, and what shares its column, on the narrowest', () => {
		expect(isUsual(fitArrangement(chatLeft, SMALL))).toBe(true);
		const shared = movePanel(usual, 'chat', { kind: 'under', panel: SIDEBAR });
		expect(fitArrangement(shared, SMALL)).toEqual(shared);
	});

	it('offers only where a panel fits and isn’t already', () => {
		expect(spotsFor(usual, 'chat', LAPTOP)).toEqual([
			{ kind: 'side', side: 'left' },
			{ kind: 'side', side: 'right' },
			{ kind: 'over', panel: SIDEBAR },
			{ kind: 'under', panel: SIDEBAR }
		]);
		expect(spotsFor(usual, 'chat', SMALL).map((spot) => spot.kind)).toEqual(['over', 'under']);
		expect(spotsFor(usual, SIDEBAR, SMALL)).toEqual([{ kind: 'side', side: 'left' }]);
		expect(spotsFor(chatLeft, 'chat', LAPTOP)).not.toContainEqual({ kind: 'side', side: 'left' });
		expect(spotsFor(chatLeft, 'chat', LAPTOP)).toContainEqual({ kind: 'inside' });
	});
});

describe('a remembered arrangement', () => {
	const views: View[] = ['chat', 'notes', 'night'];
	it('reads back as it was kept', () => {
		expect(readArrangement(JSON.parse(JSON.stringify(chatLeft)), views)).toEqual(chatLeft);
	});

	it.each([
		null,
		'left',
		{ left: [['chat']] },
		{ left: [['chat']], right: [] },
		{ left: [['chat'], ['chat']], right: [[SIDEBAR]] },
		{ left: [['gone']], right: [[SIDEBAR]] },
		{ left: [[]], right: [[SIDEBAR]] },
		{ left: [], right: [[SIDEBAR, 'chat', 'notes']] }
	])('is the usual one for %j', (raw) => {
		expect(readArrangement(raw, views)).toEqual(usual);
	});
});
