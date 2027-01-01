import { afterEach, expect, it, vi } from 'vitest';
import { openSession, toSavedGame } from '#lib/core/engine/index.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { saveTownGroup, townGroupOf } from '#lib/features/modes/town-groups.ts';
import type { RoomHost } from '../host.svelte.ts';
import { HostTowns } from './host-towns.svelte.ts';

afterEach(() => localStorage.clear());

async function town() {
	// Every scenario plays the same game, and each town has its own.
	const { log, game } = scenario(['outlaw', 'barkeep']).session;
	const own = JSON.stringify(log).replaceAll(`"${game.gameId}"`, `"${crypto.randomUUID()}"`);
	const session = openSession(JSON.parse(own));
	await gameStore().save(toSavedGame(session, 1));
	return (await OpenGame.open(testGameData(), session.game.gameId))!;
}

/** This device's room, which hears `sent`; `together` once the room says it has several towns. */
function room(together = false) {
	const sent: ClientMessage[] = [];
	const host = {
		hello: () => {},
		send: (message: ClientMessage) => !!sent.push(message),
		phase: { forPlayers: () => undefined },
		table: { lookOf: () => ({}) },
		rolesShown: {},
		seatLooks: {},
		storytellers: { together, ready: true, connected: vi.fn(), me: 'morgan' }
	};
	const towns = new HostTowns(host as unknown as RoomHost);
	Object.assign(host, { gameTowns: towns });
	const told = () => sent.splice(0);
	return { host, towns, told };
}

const news = (games: string[], open: number): ServerMessage => ({
	type: 'game-towns',
	games,
	open
});

async function twoTowns() {
	const [one, two] = [await town(), await town()];
	const gameIds = [one.game.gameId, two.game.gameId];
	saveTownGroup({ groupId: 'g', modeId: '', gameIds, createdAt: 1 });
	return { one, two, gameIds };
}

it('tells the room of every town, and which one is open here', async () => {
	const { two, gameIds } = await twoTowns();
	const { towns, told } = room();
	towns.attach(two);
	expect(told()).toEqual([
		{ type: 'game-towns', games: gameIds },
		{ type: 'open-game-town', town: 1 },
		{ type: 'in-game-town', town: 0, message: { type: 'want-shared-game' } }
	]);
	// The first word was said before the room opened town 2.
	towns.receive(news(gameIds, 0));
	expect(towns.mayShare(gameIds[1])).toBe(false);
	towns.receive(news(gameIds, 1));
	expect(towns.mayShare(gameIds[1])).toBe(true);
	expect(towns.here).toBe(1);
	expect(told()).toEqual([]);
});

it('opens another town in the room as its game opens here', async () => {
	const { one, two, gameIds } = await twoTowns();
	const { host, towns, told } = room();
	towns.attach(one);
	towns.receive(news(gameIds, 0));
	host.storytellers.together = true;
	host.storytellers.connected.mockClear();
	told();
	towns.attach(two);
	expect(host.storytellers.connected).toHaveBeenCalled();
	expect(told()).toEqual([
		{ type: 'open-game-town', town: 1 },
		{ type: 'in-game-town', town: 0, message: { type: 'want-shared-game' } }
	]);
});

it('goes on with one town when another game starts', async () => {
	const { one, gameIds } = await twoTowns();
	const { towns, told } = room();
	towns.attach(one);
	towns.receive(news(gameIds, 0));
	told();
	towns.attach(await town());
	expect(told()).toEqual([{ type: 'game-towns', games: [] }]);
	expect(towns.several).toBe(false);
});

it('says nothing of towns for a game with one', async () => {
	const { towns, told } = room();
	towns.attach(await town());
	towns.connected();
	expect(told()).toEqual([]);
});

it('keeps the towns of a room it came to run', async () => {
	const games = [(await town()).game.gameId, 'not-here-yet'];
	const { towns } = room(true);
	towns.receive(news(games, 1));
	expect(townGroupOf(games[0])?.gameIds).toEqual(games);
});

it('shares a town nobody has told the room of, and follows it from then on', async () => {
	const { one, two, gameIds } = await twoTowns();
	const { towns, told } = room();
	towns.attach(one);
	towns.receive(news(gameIds, 0));
	told();
	const from = (message: ServerMessage) =>
		towns.receive({ type: 'from-game-town', town: 1, message } as ServerMessage);
	from({ type: 'share-wanted' });
	const share = await vi.waitFor(() => {
		const [first] = told();
		expect(first).toMatchObject({ type: 'in-game-town', town: 1, message: { type: 'share-game' } });
		return (first as { message: Record<string, unknown> }).message;
	}, 5000);
	const { id, gameId, version, log, desk } = share;
	from({
		type: 'shared-game',
		gameId,
		version,
		log,
		desk: { ...(desk as object), ended: { ended: { endedAt: 1 } } },
		last: id,
		recent: [id]
	} as ServerMessage);
	await vi.waitFor(() => expect(towns.others?.of(two.game.gameId)?.viewOnly).toBe(true), 5000);
	// Its own screens open here, so it is theirs.
	towns.attach(two);
	expect(towns.others?.of(two.game.gameId)).toBeUndefined();
});
