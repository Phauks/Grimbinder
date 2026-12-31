import { describe, expect, it } from 'vitest';
import { SIDEBAR, type PanelId, type Spot } from './arrangement.ts';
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
});
