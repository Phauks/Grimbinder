import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CALL_HOST_FORMAT } from '#lib/core/sync/call-host.ts';
import {
	barHeight,
	BARS,
	hears,
	mbps,
	newHostState,
	parseEngineLine,
	runsLow,
	type EngineEvent
} from './host-state.ts';

const after = (...events: EngineEvent[]) => events.reduce(hears, newHostState());
const figures = (up: number): EngineEvent => ({ type: 'figures', up, people: [] });

describe('the call host window', () => {
	it('shows the call the engine carries', () => {
		const state = after(
			{ type: 'status', status: 'hosting', code: '670214' },
			{ type: 'figures', up: 4.2, game: 'Trouble Brewing', people: [{ name: 'Ann', relay: true }] }
		);
		expect(state).toMatchObject({ status: 'hosting', code: '670214', game: 'Trouble Brewing' });
		expect(state.people).toEqual([{ name: 'Ann', relay: true }]);
	});

	it('adds a bar every five seconds, the mean of them', () => {
		const state = after(...[1, 2, 3, 4, 5, 9].map(figures));
		expect(state.bars).toHaveLength(BARS);
		expect(state.bars.at(-1)).toBe(3);
		expect(state.bars.at(-2)).toBe(0);
		expect(barHeight(state, 3)).toBe(1);
	});

	it('warns only when a call takes nearly all there is', () => {
		const on: EngineEvent = { type: 'status', status: 'hosting' };
		expect(runsLow(after(on, { type: 'speed', up: 10 }, figures(8.4)))).toBe(false);
		expect(runsLow(after(on, { type: 'speed', up: 10 }, figures(8.6)))).toBe(true);
		// Not measured yet, so there is nothing to compare with.
		expect(runsLow(after(on, figures(50)))).toBe(false);
	});

	it('reads the engine’s lines and leaves others alone', () => {
		expect(parseEngineLine('{"type":"speed","up":22}')).toEqual({ type: 'speed', up: 22 });
		expect(parseEngineLine('{"type":"later"}')).toBeNull();
		expect(parseEngineLine('not a line')).toBeNull();
	});

	it('shows speeds shortly', () => {
		expect([0, 7.94, 11.2, 22.4].map(mbps)).toEqual(['0.0', '7.9', '11.2', '22']);
	});
});

it('the engine speaks the format this room does', () => {
	const engine = readFileSync('programs/call-host/engine/room.go', 'utf8');
	expect(engine).toContain(`const format = "${CALL_HOST_FORMAT}"`);
});
