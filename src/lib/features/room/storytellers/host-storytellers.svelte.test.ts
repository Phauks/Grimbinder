import { afterEach, expect, it, vi } from 'vitest';
import { replay, toSavedGame } from '#lib/core/engine/index.ts';
import type { StorytellersView } from '#lib/core/sync/room-storytellers.ts';
import { marked } from '#lib/core/sync/shared-game.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import { hostRoom } from '../host-storage.ts';
import type { RoomHost } from '../host.svelte.ts';
import { HostStorytellers } from './host-storytellers.svelte.ts';

const host = { send: () => true, resend: () => {} } as unknown as RoomHost;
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
