import { afterEach, expect, it, vi } from 'vitest';
import { replay, SAVED_GAME_VERSION, toSavedGame } from '#lib/core/engine/index.ts';
import type { StorytellersView } from '#lib/core/sync/room-storytellers.ts';
import type { ServerMessage } from '#lib/core/sync/room.ts';
import { marked } from '#lib/core/sync/shared-game.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { hostRoom } from '../host-storage.ts';
import { HostTowns } from '../game-towns/host-towns.svelte.ts';
import type { RoomHost } from '../host.svelte.ts';
import { HostStorytellers } from './host-storytellers.svelte.ts';

/** A room with one game. */
const gameTowns = new HostTowns({} as RoomHost);
const host = { gameTowns, send: () => true, resend: () => {} } as unknown as RoomHost;
const list: StorytellersView = {
	type: 'storytellers',
	list: [
		{ id: 'morgan', name: 'Alex', here: true },
		{ id: 'riley', name: 'Alex', here: true, you: true }
	],
	publishes: false
};

afterEach(() => localStorage.clear());

/** A game Riley runs with Morgan, who has the same name, saved on Riley's device. */
async function shared() {
	const { session } = scenario(['outlaw', 'barkeep'])
		.do({ type: 'SetGameNote', title: 'Plan', text: 'Morgan’s own', hidden: false })
		.dies('outlaw');
	const { gameId } = session.game;
	await gameStore().save(toSavedGame({ ...session, log: marked(session.log, 'morgan') }, 1));
	hostRoom.write({ code: 'ABCDEF', key: 'key', together: {} });
	const before = new HostStorytellers(host);
	before.restore({});
	before.receive(list);
	before.runs(gameId);
	expect(hostRoom.read()?.together).toEqual({ me: 'riley', gameId });
	const notes = async () => replay((await gameStore().load(gameId))!.log).notes ?? [];
	expect(await notes()).toHaveLength(1);
	return { before, notes };
}

// A page that was closed meanwhile knows nothing of the game but what it kept with the room.
it('lets go of the others’ notes when it was taken off while its page was closed', async () => {
	const { notes } = await shared();
	const opened = new HostStorytellers(host);
	opened.restore(hostRoom.read()?.together);
	opened.left();
	await vi.waitFor(async () => expect(await notes()).toEqual([]));
});

it('keeps the whole game once it is over', async () => {
	const { before, notes } = await shared();
	before.runs(undefined);
	before.left();
	await new Promise((done) => setTimeout(done, 50));
	expect(await notes()).toHaveLength(1);
});

// A page that loads again hears the room's game while it is still opening its own.
it('shares the game again when its page opened it as the room told of it', async () => {
	const { session } = scenario(['outlaw', 'barkeep']);
	const { gameId } = session.game;
	const log = marked(session.log, 'morgan');
	await gameStore().save(toSavedGame({ ...session, log }, 1));
	const open = (await OpenGame.open(testGameData(), gameId))!;
	const sent: string[] = [];
	const told: ServerMessage = {
		type: 'shared-game',
		gameId,
		version: SAVED_GAME_VERSION,
		last: 'a',
		recent: ['a'],
		log,
		desk: {}
	};
	const room = {
		gameTowns,
		resend: () => {},
		clearGame: () => {},
		send: ({ type }: { type: string }) => {
			sent.push(type);
			if (type === 'want-shared-game') storytellers.receive(told);
			return true;
		},
		get storytellers() {
			return storytellers;
		}
	} as unknown as RoomHost;
	hostRoom.write({ code: 'ABCDEF', key: 'key', together: { gameId } });
	const storytellers: HostStorytellers = new HostStorytellers(room);
	storytellers.restore(hostRoom.read()?.together);
	storytellers.receive(list);
	// The save the room's game waits for is when this page opens its own.
	const save = vi.spyOn(gameStore(), 'save').mockImplementationOnce(async () => {
		storytellers.attach(open);
	});
	storytellers.receive(told);
	// Sharing is its own download (shared-link.svelte.ts), past the usual second on a busy machine.
	await vi.waitFor(() => expect(open.shared).toBe(true), { timeout: 10_000 });
	save.mockRestore();
	open.run({ type: 'SetStorytellerName', name: 'Morgan and Riley' });
	expect(sent).toContain('shared-change');
});
