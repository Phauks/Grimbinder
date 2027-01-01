import { describe, expect, it } from 'vitest';
import { SIDEBAR, VIDEOS, type PanelId, type Spot } from './arrangement.ts';
import { zonesFor, type Rect } from './panel-zones.ts';

const board: Rect = { left: 0, top: 0, width: 1000, height: 800 };
const sidebar: Rect = { left: 1000, top: 0, width: 400, height: 800 };
const over: Spot<'chat'> = { kind: 'over', panel: SIDEBAR };
const under: Spot<'chat'> = { kind: 'under', panel: SIDEBAR };
const usual = new Map<PanelId<'chat'>, Rect>([[SIDEBAR, sidebar]]);

describe('where a dragged panel can be let go', () => {
	it('is a strip down each side of the board', () => {
		const zones = zonesFor(
			[
				{ kind: 'side', side: 'left' },
				{ kind: 'side', side: 'right' }
			],
			'chat',
			usual,
			board
		);
		expect(zones.map(({ rect }) => [rect.left, rect.width])).toEqual([
			[0, 400],
			[600, 400]
		]);
	});

	it('leaves the middle of the sidebar as no move, for a view in it', () => {
		const zones = zonesFor([over, under], 'chat', usual, board);
		expect(zones.map(({ rect }) => [rect.top, rect.height])).toEqual([
			[0, 240],
			[560, 240]
		]);
	});

	it('puts a view back from the middle of the sidebar, or anywhere on it once it is shared', () => {
		const out = new Map(usual).set('chat', { ...board, width: 320 });
		const back = zonesFor([over, under, { kind: 'inside' }], 'chat', out, board).at(-1);
		expect([back?.rect.top, back?.rect.height]).toEqual([240, 320]);
		expect(zonesFor([{ kind: 'inside' }], 'chat', out, board)[0].rect).toEqual(sidebar);
	});

	it('is half of any other panel', () => {
		const out = new Map(usual).set('chat', { ...board, width: 320 });
		const [zone] = zonesFor<'chat'>([{ kind: 'under', panel: 'chat' }], SIDEBAR, out, board);
		expect([zone.rect.top, zone.rect.height]).toEqual([400, 400]);
	});

	it("puts the videos back from the board's foot, clear of its sides", () => {
		const out = new Map(usual).set(VIDEOS, { ...board, width: 320 });
		const [side, back] = zonesFor<'chat'>(
			[{ kind: 'side', side: 'right' }, { kind: 'inside' }],
			VIDEOS,
			out,
			board
		);
		expect([side.rect.top, side.rect.height]).toEqual([0, 600]);
		expect(back.rect).toEqual({ left: 0, top: 600, width: 1000, height: 200 });
	});

	it("is another place's middle for a tab there, and its ends for half of it", () => {
		const out = new Map(usual).set('chat', { ...board, width: 320 });
		const zones = zonesFor<'chat' | 'notes'>(
			[
				{ kind: 'over', panel: 'chat' },
				{ kind: 'under', panel: 'chat' },
				{ kind: 'with', panel: 'chat' }
			],
			'notes',
			out,
			board
		);
		expect(zones.map(({ rect }) => [rect.top, rect.height])).toEqual([
			[0, 240],
			[560, 240],
			[240, 320]
		]);
	});

	it('leaves the middle of the place it is a tab of as no move', () => {
		const shared = { ...board, width: 320 };
		const out = new Map<PanelId<'chat' | 'notes'>, Rect>(usual)
			.set('chat', shared)
			.set('notes', shared);
		const [zone] = zonesFor([{ kind: 'over', panel: 'chat' }], 'notes', out, board);
		expect(zone.rect.height).toBe(240);
	});
});
