import { describe, expect, it } from 'vitest';
import {
	SIDEBAR,
	USUAL_SIZES,
	keepPanels,
	VIDEOS,
	columnWidths,
	fitArrangement,
	isUsual,
	movePanel,
	placeOf,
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
const chatLeft: Arrangement<View> = { left: [[['chat']]], right: [[[SIDEBAR]]] };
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
			right: [[['chat']], [[SIDEBAR]]]
		});
	});

	it('puts a new column inside the ones already there', () => {
		expect(movePanel(chatLeft, 'notes', { kind: 'side', side: 'left' }).left).toEqual([
			[['chat']],
			[['notes']]
		]);
	});

	it('shares a column, over or under the panel in it', () => {
		expect(movePanel(usual, 'chat', { kind: 'over', panel: SIDEBAR }).right).toEqual([
			[['chat'], [SIDEBAR]]
		]);
		expect(movePanel(chatLeft, 'notes', { kind: 'under', panel: 'chat' }).left).toEqual([
			[['chat'], ['notes']]
		]);
	});

	it('swaps two panels that share a column', () => {
		const shared = movePanel(usual, 'chat', { kind: 'under', panel: SIDEBAR });
		expect(movePanel(shared, 'chat', { kind: 'over', panel: SIDEBAR }).right).toEqual([
			[['chat'], [SIDEBAR]]
		]);
	});

	it('leaves a full column as it is', () => {
		const full: Arrangement<View> = { left: [[['chat'], ['notes']]], right: [[[SIDEBAR]]] };
		expect(movePanel(full, 'night', { kind: 'under', panel: 'chat' })).toBe(full);
	});

	it('puts a view back in the sidebar, and its empty column goes', () => {
		expect(isUsual(movePanel(chatLeft, 'chat', { kind: 'inside' }))).toBe(true);
		expect(movePanel(usual, SIDEBAR, { kind: 'inside' })).toBe(usual);
	});

	it('moves the sidebar itself', () => {
		expect(movePanel(usual, SIDEBAR, { kind: 'side', side: 'left' })).toEqual({
			left: [[[SIDEBAR]]],
			right: []
		});
	});
});

describe('several panels in one place', () => {
	const joined = movePanel(chatLeft, 'notes', { kind: 'with', panel: 'chat' });

	it('are tabs in the order they came', () => {
		expect(joined.left).toEqual([[['chat', 'notes']]]);
		expect(placeOf(joined, 'notes')).toEqual(['chat', 'notes']);
		expect(movePanel(joined, 'night', { kind: 'with', panel: 'notes' }).left).toEqual([
			[['chat', 'notes', 'night']]
		]);
	});

	it('come apart again, and the place stays while one is left', () => {
		expect(movePanel(joined, 'chat', { kind: 'under', panel: 'notes' }).left).toEqual([
			[['notes'], ['chat']]
		]);
		expect(movePanel(joined, 'chat', { kind: 'side', side: 'right' })).toEqual({
			left: [[['notes']]],
			right: [[['chat']], [[SIDEBAR]]]
		});
		expect(movePanel(joined, 'notes', { kind: 'inside' })).toEqual(chatLeft);
	});

	it('takes four, as many as fit the narrowest column', () => {
		const usual = usualArrangement<string>();
		const four = ['b', 'c', 'd'].reduce(
			(all, panel) => movePanel(all, panel, { kind: 'with', panel: 'a' }),
			movePanel(usual, 'a', { kind: 'side', side: 'left' })
		);
		expect(four.left).toEqual([[['a', 'b', 'c', 'd']]]);
		expect(movePanel(four, 'e', { kind: 'with', panel: 'a' })).toBe(four);
	});

	it('never has the sidebar among them', () => {
		expect(movePanel(joined, SIDEBAR, { kind: 'with', panel: 'chat' })).toBe(joined);
		expect(spotsFor(usual, 'chat', WIDE).map(({ kind }) => kind)).not.toContain('with');
		const raw = { left: [], right: [[[SIDEBAR, 'chat']]] };
		expect(readArrangement(raw, ['chat'])).toEqual(usual);
	});

	it('offers each other place once', () => {
		const offered = spotsFor(joined, 'night', WIDE).filter((spot) => 'panel' in spot);
		expect(offered.map((spot) => `${spot.kind} ${spot.panel}`)).toEqual([
			'over chat',
			'under chat',
			'with chat',
			'over sidebar',
			'under sidebar'
		]);
	});

	it('share the sizes of their column', () => {
		const sizes = splitColumn(USUAL_SIZES, [['chat', 'notes'], ['night']], 0.7);
		expect(topShare([['notes'], ['night']], sizes)).toBe(0.7);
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
		{ left: [[['chat']]] },
		{ left: [[['chat']]], right: [] },
		{ left: [[['chat']], [['chat']]], right: [[[SIDEBAR]]] },
		{ left: [[['gone']]], right: [[[SIDEBAR]]] },
		{ left: [[]], right: [[[SIDEBAR]]] },
		{ left: [], right: [[[SIDEBAR], ['chat'], ['notes']]] }
	])('is the usual one for %j', (raw) => {
		expect(readArrangement(raw, views)).toEqual(usual);
	});
});

describe('resizing', () => {
	it('gives only a resized column a width of its own', () => {
		const sizes = resizeColumn(USUAL_SIZES, [['chat']], 25);
		expect(columnWidths(chatLeft, WIDE, sizes)).toEqual([25, undefined]);
		expect(columnWidths(chatLeft, WIDE, resizeColumn(sizes, [['chat']], undefined))).toEqual([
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
		const sizes = resizeColumn(USUAL_SIZES, [['chat']], 45);
		expect(fitArrangement(chatLeft, LAPTOP, sizes)).toEqual(chatLeft);
		const [chat] = columnWidths(chatLeft, LAPTOP, sizes);
		expect(chat).toBeGreaterThanOrEqual(20);
		expect(chat).toBeLessThan(45);
	});

	it('goes by the sidebar in a column it shares', () => {
		const shared: Arrangement<View> = { left: [], right: [[['chat'], [SIDEBAR]]] };
		const sizes = resizeColumn(USUAL_SIZES, [['chat']], 19);
		expect(columnWidths(shared, LAPTOP, sizes)).toEqual([undefined]);
	});

	it('splits a shared column, leaving each panel a quarter at least', () => {
		const column = [['chat'], ['notes']] as const;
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

describe('the videos', () => {
	const left: Arrangement<View> = { left: [[[VIDEOS]]], right: [[[SIDEBAR]]] };

	it('are a panel beside any views, while there are any', () => {
		expect(movePanel(usual, VIDEOS, { kind: 'side', side: 'left' })).toEqual(left);
		expect(readArrangement(left, ['chat'])).toEqual(left);
		expect(keepPanels(left, ['chat', VIDEOS])).toEqual(left);
		expect(keepPanels(left, ['chat'])).toEqual(usual);
	});

	it('go back by the board, which is no move while they are there', () => {
		expect(movePanel(left, VIDEOS, { kind: 'inside' })).toEqual(usual);
		expect(spotsFor(usual, VIDEOS, WIDE)).not.toContainEqual({ kind: 'inside' });
		expect(spotsFor(left, VIDEOS, WIDE)).toContainEqual({ kind: 'inside' });
	});
});
