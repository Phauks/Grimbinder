import { describe, expect, it } from 'vitest';
import {
	SIDEBAR,
	USUAL_SIZES,
	columnWidths,
	fitArrangement,
	isUsual,
	movePanel,
	readArrangement,
	readSizes,
	resizeColumn,
	splitColumn,
	roomToMove,
	spotsFor,
	topShare,
	usualArrangement,
	widthLimits,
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

describe('resizing', () => {
	it('gives only a resized column a width of its own', () => {
		const sizes = resizeColumn(USUAL_SIZES, ['chat'], 25);
		expect(columnWidths(chatLeft, WIDE, sizes)).toEqual([25, undefined]);
		expect(columnWidths(chatLeft, WIDE, resizeColumn(sizes, ['chat'], undefined))).toEqual([
			undefined,
			undefined
		]);
	});

	it('lets a column grow until the board has the least it needs', () => {
		const { now, least, most } = widthLimits(chatLeft, 0, WIDE, USUAL_SIZES);
		expect(now).toBe(20);
		expect(least).toBe(18);
		// 120 rem, less the board's 33, the sidebar's 36 and a gap beside each column.
		expect(most).toBe(120 - 33 - 36 - 2);
	});

	it('never lets a narrow screen make the sidebar wider than it has room for', () => {
		const { now, most } = widthLimits(usual, 0, SMALL, USUAL_SIZES);
		expect(most).toBeGreaterThanOrEqual(now);
		expect(most).toBeLessThanOrEqual(SMALL - 33);
	});

	it('takes a wide column back before a panel has to go', () => {
		const sizes = resizeColumn(USUAL_SIZES, ['chat'], 45);
		expect(fitArrangement(chatLeft, LAPTOP, sizes)).toEqual(chatLeft);
		const [chat] = columnWidths(chatLeft, LAPTOP, sizes);
		expect(chat).toBeGreaterThanOrEqual(20);
		expect(chat).toBeLessThan(45);
	});

	it('goes by the sidebar in a column it shares', () => {
		const shared: Arrangement<View> = { left: [], right: [['chat', SIDEBAR]] };
		const sizes = resizeColumn(USUAL_SIZES, ['chat'], 19);
		expect(columnWidths(shared, LAPTOP, sizes)).toEqual([undefined]);
	});

	it('splits a shared column, leaving each panel a quarter at least', () => {
		const column = ['chat', 'notes'] as const;
		expect(topShare(column, USUAL_SIZES)).toBe(0.5);
		expect(topShare(column, splitColumn(USUAL_SIZES, column, 0.7))).toBe(0.7);
		expect(topShare(column, splitColumn(USUAL_SIZES, column, 0.95))).toBe(0.75);
	});

	it('reads back only sizes it can use', () => {
		const views: View[] = ['chat', 'notes'];
		const kept = {
			widths: { chat: 25, night: 30, notes: 'wide' },
			shares: { chat: 0.6, notes: 2 }
		};
		expect(readSizes(kept, views)).toEqual({ widths: { chat: 25 }, shares: { chat: 0.6 } });
		expect(readSizes(undefined, views)).toEqual(USUAL_SIZES);
	});
});
