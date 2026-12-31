/**
 * Saved games on several devices and one account (Trevor, 2026-12-18: "account sync should sync
 * everything"): nothing played is ever lost, whichever device played last, and a deleted game
 * stays deleted. Each device here runs the real pass and the real conflict rules (outbox.ts)
 * against a small stand-in for the server.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
	createGame,
	dispatch,
	openSession,
	toSavedGame,
	type EngineContext,
	type SavedGame
} from '#lib/core/engine/index.ts';
import type { ProfileDoc } from '#lib/core/protocol/account/account-protocol.ts';
import {
	collapse,
	resolveConflict,
	toChange,
	type OutboxEntry
} from '#lib/features/account/sync/outbox.ts';
import { fromBody, signature, toBody, type DeviceGame } from './game-docs.ts';
import { gamesToOffer, syncGames, type GameBook } from './sync-games.ts';

let clock = 0;
let nextId = 0;
const ctx: EngineContext = {
	characters: new Map(),
	newId: () => `id-${++nextId}`,
	now: () => ++clock,
	random: () => 0.5
};

function newGame(): SavedGame {
	const script = { meta: { name: 'Two phones' }, entries: [] };
	const made = createGame({ type: 'CreateGame', script, playerCount: 5 }, ctx);
	if (!made.ok) throw new Error(made.error.message);
	return toSavedGame(made.session, ++clock);
}

/** The game after naming the player in the first seat, which is what "playing" is here. */
function named(saved: SavedGame, playerName: string): SavedGame {
	const session = openSession(saved.log);
	const seatId = session.game.seating[0];
	const next = dispatch(session, { type: 'RenameSeat', seatId, playerName }, ctx);
	if (!next.ok) throw new Error(next.error.message);
	return toSavedGame(next.session, ++clock);
}
const firstName = (saved: SavedGame): string | undefined => {
	const { game } = openSession(saved.log);
	return game.seats[game.seating[0]].playerName;
};

/** The account's documents, saved only on top of the newest revision, as the server does. */
class Server {
	docs = new Map<string, ProfileDoc>();
	put(entry: OutboxEntry): { ok: boolean; doc: ProfileDoc } {
		const { id, baseRev, body, deleted } = toChange(entry);
		const have = this.docs.get(id);
		if (baseRev !== (have?.rev ?? 0)) {
			return {
				ok: false,
				doc: have ?? { id, kind: 'game', rev: 0, updatedAt: 0, deleted: true }
			};
		}
		const doc: ProfileDoc = {
			id,
			kind: 'game',
			rev: baseRev + 1,
			updatedAt: ++clock,
			deleted: deleted === true,
			...(deleted ? {} : { body })
		};
		this.docs.set(id, doc);
		return { ok: true, doc };
	}
}

/** One device: its games, what it remembers, and its copy of the account. */
class Device {
	games = new Map<string, DeviceGame>();
	book: GameBook = { joined: true, games: {} };
	changed = new Set<string>();
	/** Large games sent a moment ago. */
	waiting = new Set<string>();
	stored = new Map<string, ProfileDoc>();
	outbox = new Map<string, OutboxEntry>();

	constructor(private readonly server: Server) {}

	private readonly onDevice = {
		ids: async () => [...this.games.keys()],
		read: async (id: string) => structuredClone(this.games.get(id)),
		write: async (game: DeviceGame) => void this.games.set(game.saved.gameId, game),
		delete: async (id: string) => void this.games.delete(id)
	};
	private readonly inAccount = {
		docs: (): ProfileDoc[] => {
			const all = new Map(this.stored);
			for (const [id, e] of this.outbox) {
				const rev = this.stored.get(id)?.rev ?? 0;
				all.set(id, { id, kind: 'game', rev, updatedAt: 0, deleted: !!e.deleted, body: e.body });
			}
			return [...all.values()].filter((doc) => !doc.deleted);
		},
		waiting: (id: string) => this.outbox.has(id),
		deletedRev: (id: string) => {
			const doc = this.stored.get(id);
			return doc?.deleted ? doc.rev : undefined;
		},
		save: async (id: string, body: unknown, baseRev: number) => this.queue(id, baseRev, body)
	};

	private queue(id: string, baseRev: number, body?: unknown): void {
		const next: OutboxEntry = {
			userId: 'u',
			kind: 'game',
			id,
			baseRev,
			queuedAt: ++clock,
			changedAt: clock,
			...(body === undefined ? { deleted: true } : { body })
		};
		this.outbox.set(id, collapse(this.outbox.get(id), next));
	}

	play(saved: SavedGame, beside: Record<string, string> = {}): void {
		this.games.set(saved.gameId, { saved, beside });
		this.changed.add(saved.gameId);
	}
	delete(id: string): void {
		this.games.delete(id);
		if (this.book.games[id]) this.queue(id, this.stored.get(id)?.rev ?? 0);
		delete this.book.games[id];
	}
	pass(): Promise<string[]> {
		return syncGames(this.onDevice, this.inAccount, this.book, {
			has: (id) => this.changed.has(id),
			settled: (id) => void this.changed.delete(id),
			changed: (id) => void this.changed.add(id),
			waits: (id) => this.waiting.has(id)
		});
	}
	offered(): Promise<string[]> {
		return gamesToOffer(this.onDevice, this.inAccount, this.book);
	}
	/** Sends what waits and takes what the account has. */
	exchange(): void {
		for (const [id, entry] of [...this.outbox]) {
			const { ok, doc } = this.server.put(entry);
			this.outbox.delete(id);
			if (ok) continue;
			const { keep, requeue } = resolveConflict(toChange(entry), doc, `copy-${++nextId}`);
			this.stored.set(id, keep);
			if (requeue) this.queue(requeue.id, requeue.baseRev, requeue.body);
		}
		if (this.outbox.size > 0) this.exchange();
		for (const [id, doc] of this.server.docs) this.stored.set(id, doc);
	}
	/** What a device online does: pass, exchange, pass. */
	async sync(): Promise<void> {
		await this.pass();
		this.exchange();
		await this.pass();
	}
	names(): (string | undefined)[] {
		return [...this.games.values()].map((g) => firstName(g.saved)).toSorted();
	}
}

let server: Server;
let phone: Device;
let tablet: Device;
beforeEach(() => {
	server = new Server();
	phone = new Device(server);
	tablet = new Device(server);
});

describe('a game as a document', () => {
	it('reads back as it was sent, with everything kept beside it', async () => {
		const game: DeviceGame = {
			saved: named(newGame(), 'Ana'),
			beside: { 'night:v1:': '{"done":["0:1:dusk"]}' },
			ended: { endedAt: 5, winner: 'good' },
			recap: { id: 'r', deleteKey: 'k' }
		};
		const body = JSON.parse(JSON.stringify(await toBody(game)));
		const back = await fromBody(body, game.saved.gameId);
		expect(back).toEqual(game);
		expect(signature(back!)).toBe(body.sig);
	});

	it('takes the id it is kept under, and only parts a game has', async () => {
		const game: DeviceGame = { saved: newGame(), beside: { 'other-app': 'x' } };
		const back = await fromBody(await toBody(game), 'a-copy');
		expect(back?.beside).toEqual({});
		expect(openSession(back!.saved.log).game.gameId).toBe('a-copy');
	});

	it('leaves a body it can’t read alone', async () => {
		const good = await toBody({ saved: newGame(), beside: {} });
		expect(await fromBody({ ...good, format: 2 }, 'x')).toBeUndefined();
		expect(await fromBody({ ...good, data: 'not packed' }, 'x')).toBeUndefined();
		expect(await fromBody(null, 'x')).toBeUndefined();
	});
});

describe('saved games on two devices', () => {
	it('carries on a game on another device, and back', async () => {
		const game = named(newGame(), 'Ana');
		phone.play(game, { 'night:v1:': '1' });
		await phone.sync();
		await tablet.sync();
		expect(tablet.names()).toEqual(['Ana']);
		expect(tablet.games.get(game.gameId)?.beside).toEqual({ 'night:v1:': '1' });

		tablet.play(named(tablet.games.get(game.gameId)!.saved, 'Bea'));
		await tablet.sync();
		await phone.sync();
		expect(phone.names()).toEqual(['Bea']);
		expect(server.docs.size).toBe(1);
	});

	it('sends nothing when nothing changed', async () => {
		phone.play(newGame());
		await phone.sync();
		const [doc] = server.docs.values();
		for (const id of phone.games.keys()) phone.changed.add(id);
		await phone.sync();
		await tablet.sync();
		await tablet.sync();
		expect(server.docs.get(doc.id)?.rev).toBe(1);
	});

	it('keeps both when one game was played on two devices', async () => {
		const game = newGame();
		phone.play(game);
		await phone.sync();
		await tablet.sync();
		phone.play(named(game, 'Ana'));
		tablet.play(named(game, 'Bea'));
		await phone.sync();
		await tablet.sync();
		await phone.sync();
		expect(phone.names()).toEqual(['Ana', 'Bea']);
		expect(tablet.names()).toEqual(['Ana', 'Bea']);
		// It settles: no more copies.
		await tablet.sync();
		await phone.sync();
		await tablet.sync();
		expect(server.docs.size).toBe(2);
		// The account's version keeps the game's id.
		expect(firstName(tablet.games.get(game.gameId)!.saved)).toBe('Ana');
	});

	it('keeps a change made after the other device’s was fetched but before it was shown', async () => {
		const game = newGame();
		phone.play(game);
		await phone.sync();
		await tablet.sync();
		phone.play(named(game, 'Ana'));
		await phone.sync();
		tablet.exchange();
		tablet.play(named(game, 'Bea'));
		await tablet.sync();
		expect(tablet.names()).toEqual(['Ana', 'Bea']);
	});

	it('keeps a large game’s change until it may be sent, whatever another device sends', async () => {
		const game = named(newGame(), 'Ana');
		phone.play(game);
		await phone.sync();
		await tablet.sync();
		phone.waiting.add(game.gameId);
		phone.play(named(game, 'Bea'));
		tablet.play(named(game, 'Cat'));
		await tablet.sync();
		await phone.sync();
		expect(phone.names()).toEqual(['Bea']);
		phone.waiting.clear();
		await phone.sync();
		await tablet.sync();
		expect(phone.names()).toEqual(['Bea', 'Cat']);
		expect(tablet.names()).toEqual(['Bea', 'Cat']);
	});

	it('takes a deleted game off the other device', async () => {
		const game = newGame();
		phone.play(game);
		await phone.sync();
		await tablet.sync();
		phone.delete(game.gameId);
		await phone.sync();
		await tablet.sync();
		expect(tablet.games.size).toBe(0);
		await tablet.sync();
		await phone.sync();
		expect(phone.games.size).toBe(0);
	});

	it('brings a game back when it was played on after being deleted elsewhere', async () => {
		const game = newGame();
		phone.play(game);
		await phone.sync();
		await tablet.sync();
		phone.delete(game.gameId);
		await phone.sync();
		tablet.play(named(game, 'Bea'));
		await tablet.sync();
		await phone.sync();
		expect(phone.names()).toEqual(['Bea']);
		expect(tablet.names()).toEqual(['Bea']);
	});

	it('gets its games back after this device’s storage was cleared', async () => {
		phone.play(named(newGame(), 'Ana'));
		await phone.sync();
		phone.games.clear();
		await phone.sync();
		expect(phone.names()).toEqual(['Ana']);
	});

	it('leaves a game kept aside on the device out of the account', async () => {
		const game = newGame();
		phone.play(game);
		phone.book = { games: {} };
		expect(await phone.offered()).toEqual([game.gameId]);
		phone.book = { joined: true, games: { [game.gameId]: { rev: 0, sig: '', aside: true } } };
		await phone.sync();
		expect(server.docs.size).toBe(0);
		expect(phone.games.size).toBe(1);
		expect(await phone.offered()).toEqual([]);
	});
});
