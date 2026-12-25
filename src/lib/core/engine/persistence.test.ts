import { describe, expect, it } from 'vitest';
import { newGame, run } from '#lib/core/model/fixtures.test-support.ts';
import { dispatch, openSession, redo, undo } from './log.ts';
import {
	MemoryGameStore,
	SAVED_GAME_VERSION,
	SavedGameError,
	listSavedGames,
	readSavedGame,
	savedOlder,
	summariseSavedGame,
	toSavedGame,
	withGameId
} from './persistence.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve'];

function savedGame(savedAt = 5000) {
	const { session, ctx, seats } = newGame(names);
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: seats[0], characterId: 'outlaw' },
		{ type: 'AddSeat', playerName: 'Fay' },
		{ type: 'AddSeat', playerName: 'Gus' },
		{ type: 'RemoveSeat', seatId: seats[4] }
	);
	return { session: s, saved: toSavedGame(s, savedAt) };
}

function problem(fn: () => unknown): string {
	try {
		fn();
	} catch (e) {
		if (e instanceof SavedGameError) return e.problem;
		throw e;
	}
	return 'none';
}

describe('saved games', () => {
	it('round-trips a session through a saved game', () => {
		const { session, saved } = savedGame();
		expect(saved.schemaVersion).toBe(SAVED_GAME_VERSION);
		expect(saved.gameId).toBe(session.game.gameId);
		const loaded = readSavedGame(JSON.parse(JSON.stringify(saved)));
		expect(openSession(loaded.log).game).toEqual(session.game);
	});

	it('later changes, undo and redo do not alter the save, though its log is not copied', () => {
		const { session: first, ctx, seats } = newGame(names);
		const session = run(first, ctx, { type: 'AddSeat', playerName: 'Fay' });
		const saved = toSavedGame(session, 1);
		const before = structuredClone(saved);
		const later = run(session, ctx, { type: 'SetDead', seatId: seats[0], dead: true });
		redo(undo(undo(later)));
		dispatch(undo(later), { type: 'AddSeat', playerName: 'Gus' }, ctx);
		expect(saved).toEqual(before);
	});

	it('summarises a save without replaying it', () => {
		const { session, saved } = savedGame();
		expect(summariseSavedGame(saved)).toEqual({
			gameId: session.game.gameId,
			savedAt: 5000,
			createdAt: session.game.createdAt,
			scriptName: 'Test Brewing',
			seatCount: 6,
			days: 0,
			game: 'botc'
		});
	});

	it('names the game its script plays', () => {
		const { saved } = savedGame();
		const copy = structuredClone(saved);
		const created = copy.log.entries[0].events.find((e) => e.type === 'GameCreated');
		if (created?.type !== 'GameCreated') throw new Error('no GameCreated');
		created.script = { ...created.script, meta: { name: 'Classic', ruleset: BAR_THE_DOORS.id } };
		expect(summariseSavedGame(copy).game).toBe(BAR_THE_DOORS.id);
	});

	it("reads the script's logo for the list: an edition's own, else the author's link", () => {
		const { saved } = savedGame();
		const withMeta = (meta: { name: string; logo?: string }) => {
			const copy = structuredClone(saved);
			const created = copy.log.entries[0].events.find((e) => e.type === 'GameCreated');
			if (created?.type !== 'GameCreated') throw new Error('no GameCreated');
			created.script = { ...created.script, meta: { ...created.script.meta, ...meta } };
			return summariseSavedGame(copy).scriptLogo;
		};
		expect(withMeta({ name: 'Trouble Brewing' })).toBe('/data/logos/tb.webp');
		expect(withMeta({ name: 'Storm', logo: 'https://logo.example/storm.png' })).toBe(
			'https://logo.example/storm.png'
		);
		expect(withMeta({ name: 'Storm', logo: 'http://logo.example/storm.png' })).toBeUndefined();
		expect(summariseSavedGame(saved).scriptLogo).toBeUndefined();
	});

	it('counts the days begun, as game.pastDays does', () => {
		const { session, ctx } = newGame(names);
		expect(summariseSavedGame(toSavedGame(session, 1)).days).toBe(0);
		const later = run(session, ctx, { type: 'NewDay' }, { type: 'NewDay' });
		expect(summariseSavedGame(toSavedGame(later, 1)).days).toBe(later.game.pastDays.length);
		expect(summariseSavedGame(toSavedGame(later, 1)).days).toBe(2);
	});

	it('names the special rules it keeps for the list, not its Fabled or Loric', () => {
		const { session, ctx } = newGame(names);
		const rule = (id: string, name: string, group?: string) => ({
			id,
			name,
			...(group ? { group } : {}),
			setup: {}
		});
		const later = run(
			session,
			ctx,
			{ type: 'AddRule', rule: rule('plus-one', '+1') },
			{ type: 'AddRule', rule: rule('specters', 'Specters') },
			{ type: 'AddRule', rule: rule('luckyhorseshoe', 'Lucky Horseshoe', 'fabled') },
			{ type: 'RemoveRule', ruleId: 'specters' }
		);
		expect(summariseSavedGame(toSavedGame(session, 1)).ruleNames).toBeUndefined();
		expect(summariseSavedGame(toSavedGame(later, 1)).ruleNames).toEqual(['+1']);
	});

	it('counts seats at the cursor, so an undone seat is not counted', () => {
		const { saved } = savedGame();
		const undone = { ...saved, log: { ...saved.log, cursor: saved.log.cursor - 1 } };
		expect(summariseSavedGame(undone).seatCount).toBe(7);
	});

	it('rejects documents that are not saved games', () => {
		const { saved } = savedGame();
		for (const raw of [
			null,
			[],
			'x',
			{},
			{ schemaVersion: 0 },
			{ schemaVersion: 1.5 },
			{ ...saved, gameId: 3 },
			{ ...saved, log: { entries: [], cursor: 0 } },
			{ ...saved, log: { ...saved.log, cursor: 99 } },
			{ ...saved, log: { ...saved.log, entries: [1] } }
		]) {
			expect(problem(() => readSavedGame(raw))).toBe('invalid');
		}
	});

	it('refuses a game saved by a newer build instead of guessing', () => {
		const { saved } = savedGame();
		expect(problem(() => readSavedGame({ ...saved, schemaVersion: SAVED_GAME_VERSION + 1 }))).toBe(
			'too-new'
		);
	});

	it('refuses a game saved by an older build instead of converting it', () => {
		const { saved } = savedGame();
		expect(problem(() => readSavedGame({ ...saved, schemaVersion: SAVED_GAME_VERSION - 1 }))).toBe(
			'invalid'
		);
	});

	it('tells a game saved in an older format from anything else', () => {
		const { saved } = savedGame();
		expect(savedOlder({ ...saved, schemaVersion: SAVED_GAME_VERSION - 1 })).toBe(true);
		expect(savedOlder(saved)).toBe(false);
		expect(savedOlder({ ...saved, schemaVersion: SAVED_GAME_VERSION + 1 })).toBe(false);
		expect(savedOlder({ gameId: 'g' })).toBe(false);
	});
});

describe('MemoryGameStore and listing', () => {
	it('saves, loads, lists newest first and deletes', async () => {
		const store = new MemoryGameStore();
		const a = savedGame(1000).saved;
		const b = { ...savedGame(2000).saved, gameId: 'other' };
		await store.save(a);
		await store.save(b);
		expect(await store.load(a.gameId)).toEqual(a);
		expect(await store.load('missing')).toBeUndefined();
		const { games, unreadable } = await store.list();
		expect(games.map((g) => g.gameId)).toEqual(['other', a.gameId]);
		expect(unreadable).toEqual([]);
		await store.delete('other');
		expect((await store.list()).games.map((g) => g.gameId)).toEqual([a.gameId]);
	});

	it('lists unreadable games separately so they can be deleted', async () => {
		const store = new MemoryGameStore();
		store.putRaw('future', { schemaVersion: 99, gameId: 'future' });
		store.putRaw('broken', { schemaVersion: 1, gameId: 'broken' });
		store.putRaw('junk', 'junk');
		expect(await store.list()).toEqual({
			games: [],
			unreadable: [
				{ gameId: 'future', problem: 'too-new' },
				{ gameId: 'broken', problem: 'invalid' }
			]
		});
		await expect(store.load('future')).rejects.toBeInstanceOf(SavedGameError);
	});

	it('rethrows unexpected errors', () => {
		const exploding = {
			get schemaVersion(): number {
				throw new TypeError('boom');
			}
		};
		expect(() => listSavedGames([exploding])).toThrow(TypeError);
	});
});

describe('a copy of a game under another id', () => {
	it('opens as the same game with the new id', () => {
		const { session, saved } = savedGame();
		const copy = withGameId(saved, 'copy');
		expect(copy.gameId).toBe('copy');
		const opened = openSession(readSavedGame(copy).log);
		expect(opened.game).toEqual({ ...session.game, gameId: 'copy' });
		expect(saved.gameId).not.toBe('copy');
	});
});
