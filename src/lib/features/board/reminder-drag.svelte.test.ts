import { describe, expect, it } from 'vitest';
import { createGame, dispatch, type EngineContext } from '#lib/core/engine/index.ts';
import type { Character } from '#lib/core/data/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { onBoard } from './reminders.ts';
import { ReminderDragging } from './reminder-drag.svelte.ts';
import { boardTrayPlaces } from '#lib/features/grimoire/board-tray-places.ts';
import { TrayGestures } from './tray-gestures.svelte.ts';

/** Runs in the browser project, which can't read the data files: one hand-made character. */
const apothecary = {
	id: 'apothecary',
	name: 'Apothecary',
	type: 'minion',
	ability: '',
	setup: false,
	reminders: ['Poisoned'],
	remindersGlobal: [],
	special: []
} as unknown as Character;
let n = 0;
const ctx: EngineContext = {
	characters: new Map([['apothecary', apothecary]]),
	newId: () => `id${++n}`,
	now: () => 0,
	random: () => 0
};
const characters = ctx.characters;

/** Five seats, with a Poisoned reminder on the second (or `loose`, on no seat). */
function game(loose = false): Game {
	let made = createGame(
		{ type: 'CreateGame', script: { meta: { name: 'Drag' }, entries: [] }, playerCount: 5 },
		ctx
	);
	if (!made.ok) throw new Error(made.error.message);
	made = dispatch(
		made.session,
		{
			type: 'AddReminder',
			seatId: made.session.game.seating[1],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		},
		ctx
	);
	if (!made.ok) throw new Error(made.error.message);
	if (loose) {
		const reminderId = onBoard(made.session.game)[0].reminderId;
		made = dispatch(made.session, { type: 'LoosenReminder', reminderId }, ctx);
		if (!made.ok) throw new Error(made.error.message);
	}
	return made.session.game;
}

/** A board 500px square at the page's top left, seats on a row at y = 50%. */
function setup(g = game()) {
	const calls: unknown[][] = [];
	const confirm = {
		request: (...args: unknown[]) => calls.push(['request', ...args]),
		requestReturn: (...args: unknown[]) => calls.push(['return', ...args]),
		requestRule: (...args: unknown[]) => calls.push(['rule', ...args])
	};
	const element = document.createElement('div');
	element.getBoundingClientRect = () => new DOMRect(0, 0, 500, 500);
	const points = g.seating.map((_, i) => ({ x: 10 + i * 20, y: 50 }));
	const grimoire = {
		game: g,
		run: (command: unknown) => calls.push(['run', command])
	} as unknown as Grimoire;
	// The board's side of the bank's gestures (board-tray-places.ts), which drop the token.
	const gestures: TrayGestures = new TrayGestures(() =>
		boardTrayPlaces(() => ({
			grimoire,
			board: element,
			remDrag: dragging,
			confirm: confirm as never,
			hint: () => {}
		}))
	);
	const dragging: ReminderDragging = new ReminderDragging(
		() => ({
			game: g,
			characters,
			points,
			size: 40,
			board: { width: 500, height: 500 }
		}),
		() => gestures
	);
	const reminder = onBoard(g)[0];
	return { g, dragging, calls, reminder };
}

describe('ReminderDragging', () => {
	it('finds the seat within reach of a point', () => {
		const { g, dragging } = setup();
		expect(dragging.seatAt({ x: 31, y: 51 })).toBe(g.seating[1]);
		expect(dragging.seatAt({ x: 20, y: 80 })).toBeUndefined();
	});

	it('takes a tap only on the character token itself, a drag near it', () => {
		const { g, dragging } = setup();
		// Seat 2's token is 40px across, centred 150px in: 25px off is beside it.
		expect(dragging.seatAt({ x: 35, y: 50 })).toBe(g.seating[1]);
		expect(dragging.seatAt({ x: 35, y: 50 }, true)).toBeUndefined();
		expect(dragging.seatAt({ x: 33, y: 50 }, true)).toBe(g.seating[1]);
	});

	it('follows the finger, with the seat under it and where the reminder came from', () => {
		const { g, dragging, reminder } = setup();
		dragging.move(reminder.reminderId, g.seating[1], 250, 250, false);
		expect(dragging.drag).toEqual({
			reminderId: reminder.reminderId,
			from: g.seating[1],
			at: { x: 50, y: 50 },
			overNew: false,
			target: g.seating[2]
		});
		expect(dragging.origin?.reminder).toBe(reminder);
		expect(dragging.held).toBeUndefined();
	});

	it('asks to move a reminder dropped on another seat', () => {
		const { g, dragging, calls, reminder } = setup();
		dragging.move(reminder.reminderId, g.seating[1], 250, 250, true);
		expect(dragging.drag).toBeUndefined();
		expect(calls).toEqual([['request', reminder.reminderId, g.seating[2]]]);
	});

	it('leaves a reminder dropped back on its own seat', () => {
		const { g, dragging, calls, reminder } = setup();
		dragging.move(reminder.reminderId, g.seating[1], 150, 250, true);
		expect(calls).toEqual([]);
	});

	it('puts a loose reminder from an older build on the seat it is dropped on', () => {
		// Loose reminders are no longer made (Trevor, 2026-10-31), but a saved game may hold one.
		const { g, dragging, calls } = setup(game(true));
		const loose = g.looseReminders[0];
		dragging.move(loose.reminderId, undefined, 250, 250, false);
		expect(dragging.drag?.target).toBe(g.seating[2]);
		dragging.move(loose.reminderId, undefined, 250, 250, true);
		expect(calls).toEqual([['request', loose.reminderId, g.seating[2]]]);
	});

	it('stops on cancel', () => {
		const { g, dragging, reminder } = setup();
		dragging.move(reminder.reminderId, g.seating[1], 250, 250, false);
		dragging.cancel();
		expect(dragging.drag).toBeUndefined();
	});

	it('makes a new ∞ token like a reminder dropped on "+ New token", leaving it on its seat', () => {
		const { dragging, calls, reminder, g } = setup();
		const plus = document.createElement('button');
		plus.dataset.newToken = '';
		plus.style.cssText = 'position: fixed; left: 0; top: 0; width: 40px; height: 40px; z-index: 9';
		document.body.append(plus);
		try {
			dragging.move(reminder.reminderId, g.seating[1], 20, 20, false);
			expect(dragging.drag?.overNew).toBe(true);
			expect(dragging.drag?.target).toBeUndefined();
			dragging.move(reminder.reminderId, g.seating[1], 20, 20, true);
			const like = { characterId: 'apothecary', label: 'Poisoned' };
			expect(calls).toEqual([
				['run', { type: 'AddGenericToken', look: { note: 'Poisoned', like } }]
			]);
		} finally {
			plus.remove();
		}
	});
});
