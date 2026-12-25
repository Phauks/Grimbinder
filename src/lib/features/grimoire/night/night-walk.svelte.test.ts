import { describe, expect, it } from 'vitest';
import { flushSync } from 'svelte';
import { createGame, type EngineContext } from '#lib/core/engine/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { NightWalk, type NightWalkContext } from './night-walk.svelte.ts';
import { ReminderHand } from '#lib/features/board/reminder-hand.svelte.ts';

/** Runs in the browser project, which can't read the data files: no night order loaded. */
const ctx: EngineContext = {
	characters: new Map(),
	newId: (() => {
		let n = 0;
		return () => `id${++n}`;
	})(),
	now: () => 0,
	random: () => 0
};

function game(withCharacter: boolean): Game {
	const made = createGame(
		{ type: 'CreateGame', script: { meta: { name: 'Walk' }, entries: [] }, playerCount: 5 },
		ctx
	);
	if (!made.ok) throw new Error(made.error.message);
	const g = made.session.game;
	if (!withCharacter) return g;
	const first = g.seating[0];
	return { ...g, seats: { ...g.seats, [first]: { ...g.seats[first], characterId: 'outlaw' } } };
}

/** A NightWalk on a board whose saved view is `saved`, with `over` in its context. */
function setup(over: Partial<NightWalkContext> = {}, saved = {}, hand = new ReminderHand()) {
	const views: unknown[] = [];
	const grimoire = {
		open: { viewOnly: false },
		nightRunning: false,
		nightView: saved,
		saveNightView: (view: unknown) => views.push(view)
	} as unknown as Grimoire;
	let walk!: NightWalk;
	const stop = $effect.root(() => {
		walk = new NightWalk(() => ({
			grimoire,
			game: game(true),
			characters: ctx.characters,
			data: undefined,
			today: { changes: new Map(), died: new Set() } as never,
			rules: [],
			wakes: () => true,
			ended: false,
			busy: false,
			hand,
			bank: undefined,
			...over
		}));
	});
	flushSync();
	return { walk, views, stop };
}

describe('NightWalk', () => {
	it('comes back where it was after a reload, and keeps saving where it is', () => {
		const { walk, views, stop } = setup({}, { walk: { night: 'other', index: 3 } });
		expect(walk.walk).toEqual({ night: 'other', index: 3 });
		expect(walk.nightOn).toBe(true);
		walk.walk = undefined;
		flushSync();
		expect(views.at(-1)).toEqual({ walk: undefined, guided: undefined });
		stop();
	});

	it('can run once a seat has a character, unless the game is over or the board busy', () => {
		const ok = setup();
		expect(ok.walk.canRun).toBe(true);
		ok.stop();
		for (const over of [{ ended: true }, { busy: true }, { game: game(false) }]) {
			const { walk, stop } = setup(over);
			expect(walk.canRun, JSON.stringify(Object.keys(over))).toBe(false);
			stop();
		}
	});

	it('has no steps and does not start before the night order loads', () => {
		const { walk, stop } = setup();
		walk.run();
		expect(walk.walk).toBeUndefined();
		expect(walk.steps).toEqual([]);
		expect(walk.holders).toEqual([]);
		stop();
	});

	// Trevor, 2026-11-06: "When placing a token in night order, we should revert back to grim
	// view, not a tabled list".
	it("closes the step while its reminder is in hand, and opens it again once it's put down", async () => {
		const hand = new ReminderHand();
		const held: string[] = [];
		const bank = {
			hold: (r: { characterId: string; label: string }) => {
				held.push(r.label);
				hand.held = { kind: 'placed', reminderId: 'r1' };
				return true;
			}
		};
		const { walk, stop } = setup({ bank }, {}, hand);
		walk.guideOpen = true;
		expect(walk.placeOnBoard({ characterId: 'outlaw', label: 'Dead' })).toBe(true);
		flushSync();
		expect(held).toEqual(['Dead']);
		expect(walk.guideOpen).toBe(false);
		hand.putDown();
		flushSync();
		// After the key or tap that put it down, so an Escape doesn't close the step too.
		await new Promise((done) => setTimeout(done));
		expect(walk.guideOpen).toBe(true);
		stop();
	});

	it('moves a placed reminder by holding it from its seat', () => {
		const hand = new ReminderHand();
		const { walk, stop } = setup({}, {}, hand);
		walk.guideOpen = true;
		walk.placeOnBoard({ characterId: 'outlaw', label: 'Dead' }, { reminderId: 'r1', seatId: 's1' });
		flushSync();
		expect(hand.held).toEqual({ kind: 'placed', reminderId: 'r1', from: 's1' });
		expect(walk.guideOpen).toBe(false);
		stop();
	});

	it('puts a held reminder down when its row is tapped again, the step left open (Trevor, 2026-11-19)', () => {
		const hand = new ReminderHand();
		const { walk, stop } = setup({}, {}, hand);
		const at = { reminderId: 'r1', seatId: 's1' };
		walk.placeOnBoard({ characterId: 'outlaw', label: 'Dead' }, at);
		flushSync();
		walk.guideOpen = true;
		expect(walk.placeOnBoard({ characterId: 'outlaw', label: 'Dead' }, at)).toBe(true);
		flushSync();
		expect(hand.held).toBeUndefined();
		expect(walk.guideOpen).toBe(true);
		stop();
	});

	it('keeps the step open when the bank has no such token, for the list of players', () => {
		const { walk, stop } = setup({ bank: { hold: () => false } });
		walk.guideOpen = true;
		expect(walk.placeOnBoard({ characterId: 'outlaw', label: 'Dead' })).toBe(false);
		expect(walk.guideOpen).toBe(true);
		stop();
	});
});
