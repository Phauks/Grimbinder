import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import { gameData } from '#lib/core/model/fixtures.test-support.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import type { PlayerView } from '#lib/core/sync/room.ts';
import { playedGameList, playedPart } from './played-game-list.ts';
import { keepPlayed, playedGameOf, toldToTown } from './played-games.ts';
import { docId, fromBody } from './record-docs.ts';

const gameId = 'g1' as GameId;
const seatId = 's1' as SeatId;
const script = { meta: { name: 'Trouble Brewing' }, entries: [] } as unknown as Script;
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
			script: 'Trouble Brewing',
			storyteller: 'Robin',
			endedAt: 500,
			winner: 'good',
			day: 1,
			me: { seatId, characterId: 'cardcounter', alignment: 'good' }
		});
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

	it('follows the account as its own kind of record', () => {
		const item = playedGameOf(view(), script, undefined, 500)!;
		expect(fromBody({ type: 'played', item })).toEqual({ type: 'played', item });
		expect(fromBody({ type: 'played', item: { ...item, playedVersion: 9 } })).toBeUndefined();
		expect(docId({ type: 'played', item })).toContain('played-');
	});
});
