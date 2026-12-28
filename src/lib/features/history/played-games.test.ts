import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatch, toSavedGame, type Command } from '#lib/core/engine/index.ts';
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import { gameData, newGame } from '#lib/core/model/fixtures.test-support.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import type { PlayerView } from '#lib/core/sync/room.ts';
import { keyedPlayed } from '#lib/core/protocol/history/played-game.ts';
import { playedGameList, playedPart } from './played-game-list.ts';
import { keepPlayed, keepShared, playedGameOf, toldToTown } from './played-games.ts';
import { docId, fromBody } from './record-docs.ts';

vi.mock('#lib/features/characters/game-data.svelte.ts', async () => {
	const { gameData } = await import('#lib/core/model/fixtures.test-support.ts');
	return { loadOfficialData: () => Promise.resolve(gameData), officialData: {} };
});

const gameId = 'g1' as GameId;
const seatId = 's1' as SeatId;
const script = { meta: { name: 'First Round' }, entries: [] } as unknown as Script;
const view = (over: Partial<PlayerView> = {}): PlayerView =>
	({
		type: 'player-view',
		gameId,
		me: { seatId },
		public: {
			storytellerName: 'Robin',
			seats: [{ seatId, seatNumber: 1, playerName: 'Ana' }],
			history: {
				seats: [seatId],
				stages: [
					{ kind: 'night', number: 1, died: [], revived: [] },
					{ kind: 'day', number: 1, died: [], revived: [], executed: [], nominations: [] }
				]
			}
		},
		role: { characterId: 'cardcounter' as CharacterId, alignment: 'good' },
		ended: { winner: 'good' },
		...over
	}) as unknown as PlayerView;

describe('the games a phone played in', () => {
	const items = new Map<string, string>();
	beforeEach(() => {
		items.clear();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => items.get(key) ?? null,
			setItem: (key: string, value: string) => void items.set(key, value),
			removeItem: (key: string) => void items.delete(key)
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('keeps who won, the day it ended on and what this player was shown', () => {
		expect(playedGameOf(view(), script, undefined, 500)).toMatchObject({
			gameId,
			script: 'First Round',
			storyteller: 'Robin',
			endedAt: 500,
			winner: 'good',
			day: 1,
			me: { seatId, characterId: 'cardcounter', alignment: 'good' }
		});
	});

	it('keeps the other players’ names, without their teams, and a key never reads them', () => {
		const seats = [
			{ seatId, seatNumber: 1, playerName: 'Ana' },
			{ seatId: 's2', seatNumber: 2, playerName: 'Ben' },
			{ seatId: 's3', seatNumber: 3 },
			{ seatId: 's4', seatNumber: 4, playerName: 'Cat', notInPlay: true }
		];
		const table = { ...view().public, seats } as unknown as PlayerView['public'];
		const played = playedGameOf(view({ public: table }), script, undefined, 500)!;
		expect(played.others).toEqual([{ name: 'Ben' }]);
		expect(JSON.stringify(keyedPlayed(played))).not.toContain('Ben');
	});

	it('never replaces the teams the grimoire told', () => {
		const first = playedGameOf(view(), script, undefined, 500)!;
		const told = { ...first, others: [{ name: 'Ben', team: 'evil' as const }] };
		expect(playedGameOf(view(), script, told, 900)?.others).toEqual(told.others);
	});

	it('keeps the script’s logo for its row', () => {
		const logo = '/data/logos/tb.webp';
		expect(playedGameOf(view(), script, undefined, 500, logo)).toMatchObject({ logo });
		expect(playedGameOf(view(), script, undefined, 500)).not.toHaveProperty('logo');
	});

	it('keeps nothing while the game goes on, or for someone with no seat', () => {
		expect(playedGameOf(view({ ended: undefined }), script, undefined, 1)).toBeUndefined();
		const watching = view({ me: {} as PlayerView['me'] });
		expect(playedGameOf(watching, script, undefined, 1)).toBeUndefined();
	});

	it('keeps when it ended and the true character once those are known', () => {
		const first = playedGameOf(view(), script, undefined, 500)!;
		const told = { ...first, me: { ...first.me, characterId: 'impostor' as CharacterId } };
		expect(playedGameOf(view(), script, told, 900)).toMatchObject({
			endedAt: 500,
			me: { characterId: 'impostor' }
		});
	});

	it('is one row however often it is told, and none once the Storyteller reopens it', async () => {
		await keepPlayed(view(), script);
		await keepPlayed(view(), script);
		expect(playedGameList.read().map((g) => g.gameId)).toEqual([gameId]);
		await keepPlayed(view({ ended: undefined }), script);
		expect(playedGameList.read()).toEqual([]);
	});

	it('tells achievements only what the town knew, until the grimoire is shared', () => {
		const table = {
			...view().public,
			seats: [{ seatId }, { seatId: 's2' }, { seatId: 's3', traveller: 'panhandler' }],
			ruleCharacters: ['houseexceptions']
		} as unknown as PlayerView['public'];
		const told = toldToTown(view({ public: table }), script, gameData);
		expect(told).toEqual({
			players: 2,
			finalThree: false,
			ruleCharacters: ['houseexceptions'],
			inPlay: ['cardcounter'],
			seat: {
				held: [{ characterId: 'cardcounter', alignment: 'good' }],
				types: ['townsfolk'],
				team: 'good'
			}
		});
		const played = playedGameOf(view(), script, undefined, 500)!;
		expect(playedPart(played)).toBeUndefined();
		expect(playedPart({ ...played, told })).toMatchObject({
			gameId,
			endedAt: 500,
			winner: 'good',
			days: 1,
			players: 2
		});
	});

	it('takes the other players’ teams from the shared grimoire', async () => {
		const { session: started, ctx, seats } = newGame(['Me', 'Ben']);
		const [mine, theirs] = seats as SeatId[];
		let session = started;
		const run = (command: Command) => {
			const next = dispatch(session, command, ctx);
			if (!next.ok) throw new Error(next.error.message);
			session = next.session;
		};
		run({ type: 'AssignCharacter', seatId: mine, characterId: 'cardcounter' as CharacterId });
		run({ type: 'AssignCharacter', seatId: theirs, characterId: 'impostor' as CharacterId });
		const played = playedGameOf(
			view({ me: { seatId: mine } as PlayerView['me'] }),
			script,
			undefined,
			500
		)!;
		playedGameList.write([played]);
		await keepShared(gameId, { saved: toSavedGame(session, 1) } as never);
		expect(playedGameList.read()[0].others).toEqual([{ name: 'Ben', team: 'good' }]);
	});

	it('follows the account as its own kind of record', () => {
		const item = playedGameOf(view(), script, undefined, 500)!;
		expect(fromBody({ type: 'played', item })).toEqual({ type: 'played', item });
		expect(fromBody({ type: 'played', item: { ...item, playedVersion: 9 } })).toBeUndefined();
		expect(docId({ type: 'played', item })).toContain('played-');
	});
});
