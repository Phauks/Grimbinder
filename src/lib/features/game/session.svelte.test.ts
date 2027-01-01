/**
 * Runs in the Vitest browser project. The open game saves after every command, so a
 * reopened game (a reload, or a PWA update) is exactly where the Storyteller left it.
 */
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import type { Character } from '#lib/core/data/index.ts';
import { MemoryGameStore, type EngineContext } from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { rooms, seatLayouts } from '#lib/features/board/device-notes.ts';
import { endedGames } from '#lib/features/board/game-progress.ts';
import {
	addBlocker,
	addSpot,
	EMPTY_ROOM_MAP,
	moveGroup,
	nameSpot
} from '#lib/ui/seating/room-map.ts';
import { carryFrom, setNextGame } from './next-game.ts';
import { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { RoomMoves } from '#lib/features/grimoire/room-moves.svelte.ts';
import { OpenGame } from './session.svelte.ts';

const cardcounter: Character = {
	id: 'cardcounter',
	name: 'Card Counter',
	type: 'townsfolk',
	ability: '',
	setup: false,
	reminders: [],
	remindersGlobal: [],
	special: []
};
const data = { characters: [cardcounter] };
const script = {
	meta: { name: 'Test' },
	entries: [{ kind: 'official' as const, id: 'cardcounter' }]
};

function context(): EngineContext {
	let id = 0;
	return {
		characters: new Map([['cardcounter', cardcounter]]),
		newId: () => `id-${++id}`,
		now: () => 1_000 + id,
		random: () => 0.5
	};
}

describe('OpenGame', () => {
	it('saves a new game and every command, and reopens it as it was', async () => {
		const store = new MemoryGameStore();
		const game = await OpenGame.create(data, script, 5, store, context());
		const seatId = game.game.seating[0];
		expect(game.run({ type: 'RenameSeat', seatId, playerName: 'Ana' })).toEqual({
			ok: true,
			warnings: []
		});
		expect(game.run({ type: 'AssignCharacter', seatId, characterId: 'cardcounter' }).ok).toBe(true);
		await game.save();

		const reopened = await OpenGame.open(data, game.game.gameId, store, context());
		expect(reopened?.game.seats[seatId]).toMatchObject({
			playerName: 'Ana',
			characterId: 'cardcounter'
		});
		expect((await store.list()).games).toHaveLength(1);
	});

	it('saves changes made while a save is written together, as one write of the newest', async () => {
		const store = new MemoryGameStore();
		const game = await OpenGame.create(data, script, 5, store, context());
		await game.save();
		const writes: number[] = [];
		const save = store.save.bind(store);
		store.save = async (saved) => {
			writes.push(saved.log.entries.length);
			await new Promise((resolve) => setTimeout(resolve, 20));
			return save(saved);
		};
		const seatId = game.game.seating[0];
		game.run({ type: 'RenameSeat', seatId, playerName: 'Ana' });
		await Promise.resolve();
		// The first write has started; these three wait for it, then go as one.
		game.run({ type: 'RenameSeat', seatId, playerName: 'Ben' });
		game.run({ type: 'RenameSeat', seatId, playerName: 'Cat' });
		game.run({ type: 'AssignCharacter', seatId, characterId: 'cardcounter' });
		await game.save();
		expect(writes).toEqual([2, 5]);
		const reopened = await OpenGame.open(data, game.game.gameId, store, context());
		expect(reopened?.game.seats[seatId]).toMatchObject({
			playerName: 'Cat',
			characterId: 'cardcounter'
		});
	});

	it("tells a screen when one of its script's own characters is corrected", async () => {
		const own: Character = { ...cardcounter, id: 'lamplighter', name: 'Lamplighter' };
		const withOwn = (character: Character) => ({
			...script,
			entries: [...script.entries, { kind: 'custom' as const, character }]
		});
		const store = new MemoryGameStore();
		const ctx = { ...context(), characters: new Map([cardcounter, own].map((c) => [c.id, c])) };
		const game = await OpenGame.create(data, withOwn(own), 5, store, ctx);
		const abilities: (string | undefined)[] = [];
		const stop = $effect.root(() => {
			$effect(() => {
				abilities.push(game.characters.get('lamplighter')?.ability);
			});
		});
		try {
			flushSync();
			const corrected = withOwn({ ...own, ability: 'Each night, light a lamp.' });
			expect(game.run({ type: 'ChangeScript', script: corrected }).ok).toBe(true);
			flushSync();
			expect(abilities).toEqual(['', 'Each night, light a lamp.']);
		} finally {
			stop();
		}
	});

	it('refuses bad commands without changing or saving anything', async () => {
		const store = new MemoryGameStore();
		const game = await OpenGame.create(data, script, 5, store, context());
		const before = game.session;
		const result = game.run({ type: 'RenameSeat', seatId: 'nope', playerName: 'Ana' });
		expect(result.ok).toBe(false);
		expect(game.session).toBe(before);
	});

	it('keeps undo and redo across a reopen', async () => {
		const store = new MemoryGameStore();
		const game = await OpenGame.create(data, script, 5, store, context());
		const seatId = game.game.seating[0];
		game.run({ type: 'SetDead', seatId, dead: true });
		game.undo();
		await game.save();
		const reopened = (await OpenGame.open(data, game.game.gameId, store, context()))!;
		expect(reopened.game.seats[seatId].dead).toBe(false);
		expect(reopened.canRedo).toBe(true);
		reopened.redo();
		expect(reopened.game.seats[seatId].dead).toBe(true);
	});

	it('is undefined for a game that is not saved', async () => {
		expect(await OpenGame.open(data, 'missing', new MemoryGameStore())).toBeUndefined();
	});

	it('opens an ended game to look around in: History steps never change the saved game', async () => {
		const store = new MemoryGameStore();
		const game = await OpenGame.create(data, script, 5, store, context());
		const seatId = game.game.seating[0];
		game.run({ type: 'SetDead', seatId, dead: true });
		await game.save();
		endedGames.end(game.game.gameId);
		try {
			const ended = (await OpenGame.open(data, game.game.gameId, store, context()))!;
			expect(ended.viewOnly).toBe(true);
			expect(ended.run({ type: 'SetDead', seatId, dead: false }).ok).toBe(false);
			ended.goTo(1);
			expect(ended.game.seats[seatId].dead).toBe(false);
			await ended.save();
			const again = (await OpenGame.open(data, game.game.gameId, store, context()))!;
			expect(again.game.seats[seatId].dead).toBe(true);
			// Reopening returns to where the game was saved.
			ended.setViewOnly(false);
			expect(ended.game.seats[seatId].dead).toBe(true);
		} finally {
			endedGames.reopen(game.game.gameId);
		}
	});

	it('a new game from an ended one keeps when that game ended and who won', async () => {
		const store = new MemoryGameStore();
		const old = await OpenGame.create(data, script, 5, store, context());
		await old.save();
		endedGames.end(old.game.gameId, 'good');
		const before = endedGames.read()[old.game.gameId];
		try {
			setNextGame(carryFrom(old.game, false));
			let id = 0;
			const fresh = { ...context(), newId: () => `next-${++id}` };
			const next = await OpenGame.create(data, script, 5, store, fresh);
			expect(next.game.gameId).not.toBe(old.game.gameId);
			expect(endedGames.read()[old.game.gameId]).toEqual(before);
		} finally {
			endedGames.reopen(old.game.gameId);
		}
	});
});

describe('the room a new game starts in', () => {
	function named(prefix: string): EngineContext {
		let id = 0;
		return { ...context(), newId: () => `${prefix}-${++id}` };
	}
	// Trevor, 2026-12-18: "you should be able to design a room so that certain seats always
	// show up on a couch or chair": seat 2's spot, and a table. 2026-12-19: several rooms.
	const map = { ...addBlocker(addSpot(EMPTY_ROOM_MAP, { x: 50, y: 80 }, 2), 'box'), seats: 8 };
	const pub = { ...addBlocker(EMPTY_ROOM_MAP, 'round'), seats: 8 };

	it('starts a new game in the room picked, each seat with a spot on it', async () => {
		const store = new MemoryGameStore();
		const living = rooms.add('Living room', map);
		const back = rooms.add('Pub back room', pub);
		try {
			// The first room built is offered first.
			expect(rooms.chosen()?.id).toBe(living.id);
			const fresh = await OpenGame.create(data, script, 5, store, named('room-fresh'));
			expect(seatLayouts.read(fresh.game.gameId).map).toEqual(map);

			// Another room, by its id.
			const other = await OpenGame.create(data, script, 5, store, named('room-other'), undefined, {
				room: back.id
			});
			expect(seatLayouts.read(other.game.gameId).map).toEqual(pub);
			expect(rooms.ofGame(other.game.gameId)?.id).toBe(back.id);

			// Asked for none (the demo game): no room map.
			const bare = await OpenGame.create(data, script, 5, store, named('room-bare'), undefined, {
				room: false
			});
			expect(seatLayouts.read(bare.game.gameId).map).toEqual(EMPTY_ROOM_MAP);
			expect(rooms.ofGame(bare.game.gameId)).toBeUndefined();

			// None picked in New game: the next game starts with no room.
			rooms.choose(null);
			const none = await OpenGame.create(data, script, 5, store, named('room-none'));
			expect(seatLayouts.read(none.game.gameId).map).toEqual(EMPTY_ROOM_MAP);
		} finally {
			rooms.remove(living.id);
			rooms.remove(back.id);
		}
	});

	it('moves a game into another room, or out of any, without changing either room', async () => {
		const store = new MemoryGameStore();
		const living = rooms.add('Living room', map);
		const back = rooms.add('Pub back room', pub);
		try {
			const open = await OpenGame.create(data, script, 5, store, named('room-moved'), undefined, {
				room: living.id
			});
			const { gameId } = open.game;
			const grimoire = new Grimoire(open);
			grimoire.useRoom(rooms.get(back.id));
			expect(grimoire.layout.map).toEqual(pub);
			expect(seatLayouts.read(gameId).map).toEqual(pub);
			expect(rooms.ofGame(gameId)?.id).toBe(back.id);
			grimoire.useRoom(undefined);
			expect(grimoire.layout.map).toEqual(EMPTY_ROOM_MAP);
			expect(rooms.ofGame(gameId)).toBeUndefined();
			expect(rooms.get(living.id)?.map).toEqual(map);
			expect(rooms.get(back.id)?.map).toEqual(pub);
		} finally {
			rooms.remove(living.id);
			rooms.remove(back.id);
		}
	});

	// Trevor, 2026-12-25: "allow editing rooms on the spot (for example, a chair of couch is moved
	// for some purpose mid-game)", option A.
	it('moves a couch in this game only, until it is undone or saved to the room', async () => {
		const spots = [1, 2, 3, 4, 5].reduce(
			(m, seat) => addSpot(m, { x: 10 + seat * 10, y: seat < 3 ? 20 : 70 }, seat),
			EMPTY_ROOM_MAP
		);
		const couch = { ...['s1', 's2'].reduce((m, id) => nameSpot(m, id, 'Couch'), spots), seats: 5 };
		const living = rooms.add('Living room', couch);
		const back = rooms.add('Pub back room', pub);
		try {
			const open = await OpenGame.create(
				data,
				script,
				5,
				new MemoryGameStore(),
				named('room-couch'),
				undefined,
				{ room: living.id }
			);
			const grimoire = new Grimoire(open);
			const moves = new RoomMoves(() => grimoire);
			const drag = (x: number) =>
				moves.move(
					{ ...grimoire.layout, map: moveGroup(grimoire.layout.map, 'Couch', { x, y: 0 }) },
					{ kind: 'group', id: 'Couch' }
				);
			const first = () => grimoire.layout.map.spots[0].at.x;
			expect(moves.last).toBeUndefined();
			drag(10);
			drag(5);
			expect(first()).toBe(35);
			expect(moves.last?.text).toBe('You moved the Couch, in this game only');
			expect(rooms.get(living.id)?.map).toEqual(couch);
			moves.undo();
			expect(first()).toBe(30);
			moves.undo();
			expect(first()).toBe(20);
			expect(moves.last).toBeUndefined();

			drag(10);
			expect(moves.save()).toBe('Living room');
			expect(moves.last).toBeUndefined();
			expect(rooms.get(living.id)?.map.spots[0].at.x).toBe(30);

			// Another room leaves nothing to undo.
			drag(10);
			grimoire.useRoom(rooms.get(back.id));
			expect(moves.last).toBeUndefined();
			moves.undo();
			expect(grimoire.layout.map).toEqual(pub);
		} finally {
			rooms.remove(living.id);
			rooms.remove(back.id);
		}
	});

	it("keeps a map arranged in a game in that game's room, or a new room", () => {
		const living = rooms.add('Living room', map);
		try {
			rooms.startIn('kept-1' as GameId, living.id);
			rooms.keepFromGame('kept-1' as GameId, pub, 6, () => 'Room 2');
			expect(rooms.get(living.id)?.map).toEqual(pub);

			// A game with no room: nothing until its map has something, then a new room.
			rooms.keepFromGame('kept-2' as GameId, EMPTY_ROOM_MAP, 6, () => 'Room 2');
			expect(rooms.read().rooms).toHaveLength(1);
			rooms.keepFromGame('kept-2' as GameId, map, 6, () => 'Room 2');
			const made = rooms.ofGame('kept-2' as GameId);
			expect(made?.name).toBe('Room 2');
			expect(made?.map).toEqual(map);
			expect(rooms.chosen()?.id).toBe(made?.id);

			// Forgetting the game forgets which room it was in, not the room.
			seatLayouts.forget('kept-2' as GameId);
			expect(rooms.ofGame('kept-2' as GameId)).toBeUndefined();
			expect(rooms.get(made!.id)).toBeDefined();
			rooms.remove(made!.id);
		} finally {
			rooms.remove(living.id);
		}
	});
});
