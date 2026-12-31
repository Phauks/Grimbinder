/**
 * One pass that brings this device's saved games and the account's in step, over two small
 * ports so tests can run several devices against one account (`games-sync-device.svelte.ts` has
 * the real ones).
 *
 * A game is too big, and changes too often, to compare whole. The device remembers for each game
 * which revision of the account's document its copy is (`rev`) and that copy's signature
 * (`sig`), so:
 * - a game whose signature moved on here is sent, on top of `rev`;
 * - a document whose revision moved on is put on this device, unless the game changed here too:
 *   then it is sent first, and the account's conflict rules keep both versions;
 * - a game deleted in the account is deleted here, unless it changed here since.
 */
import type { GameId } from '#lib/core/model/types.ts';
import { isDocId, type ProfileDoc } from '#lib/core/protocol/account/account-protocol.ts';
import { bodySignature, fromBody, signature, toBody, type DeviceGame } from './game-docs.ts';

/** The saved games on one device. */
export interface GamesOnDevice {
	/** Every saved game that can follow the account. */
	ids(): Promise<GameId[]>;
	/** Undefined when it is gone, or was saved by another build. */
	read(gameId: GameId): Promise<DeviceGame | undefined>;
	write(game: DeviceGame): Promise<void>;
	delete(gameId: GameId): Promise<void>;
}

/** The account's documents of kind `game`, as account sync has them on this device. */
export interface GamesInAccount {
	docs(): readonly ProfileDoc[];
	waiting(id: string): boolean;
	deletedRev(id: string): number | undefined;
	save(id: string, body: unknown, baseRev: number): Promise<void>;
}

export interface GameEntry {
	/** The account's revision this device's copy is, or was made from; 0 before it has one. */
	rev: number;
	/** The copy's signature then; empty when it has to be looked at again. */
	sig: string;
	/** Kept on this device only, by the first sign-in sheet's answer. */
	aside?: true;
}

/** What a device remembers of one account's games. */
export interface GameBook {
	/** The device's own games have joined the account, or were kept aside. */
	joined?: true;
	games: Record<GameId, GameEntry>;
}

/** Games changed on this device since they were last sent. */
export interface ChangedGames {
	has(gameId: GameId): boolean;
	settled(gameId: GameId): void;
	changed(gameId: GameId): void;
	/** Whether the game is left for a later pass, as its last version was only just sent. */
	waits(gameId: GameId): boolean;
}

/** This device's games the account doesn't have and that weren't kept aside. */
export async function gamesToOffer(
	device: GamesOnDevice,
	account: GamesInAccount,
	book: GameBook
): Promise<GameId[]> {
	const theirs = new Set(account.docs().map((doc) => doc.id));
	return (await device.ids()).filter((id) => isDocId(id) && !theirs.has(id) && !book.games[id]);
}

/** Runs the pass, changing `book`; returns the games put on or taken off this device. */
export async function syncGames(
	device: GamesOnDevice,
	account: GamesInAccount,
	book: GameBook,
	changed: ChangedGames
): Promise<GameId[]> {
	const { games } = book;
	const moved: GameId[] = [];
	const here = new Set((await device.ids()).filter(isDocId));

	for (const id of here) {
		const entry = games[id];
		if (entry?.aside || (entry?.sig && !changed.has(id))) continue;
		if (changed.has(id) && changed.waits(id)) continue;
		// Settled before it is read, so a change made meanwhile is noted again.
		changed.settled(id);
		const game = await device.read(id);
		if (!game) continue;
		const sig = signature(game);
		if (entry?.sig === sig) continue;
		const doc = account.docs().find((d) => d.id === id);
		if (doc && !account.waiting(id) && bodySignature(doc.body) === sig) {
			games[id] = { rev: doc.rev, sig };
			continue;
		}
		const rev = entry?.rev ?? 0;
		try {
			await account.save(id, await toBody(game), rev);
		} catch (e) {
			changed.changed(id);
			throw e;
		}
		games[id] = { rev, sig };
	}

	for (const doc of [...account.docs()]) {
		const { id } = doc;
		const entry = games[id];
		if (account.waiting(id) || entry?.aside) continue;
		if (entry && here.has(id)) {
			if (doc.rev === entry.rev) continue;
			if (bodySignature(doc.body) === entry.sig) {
				entry.rev = doc.rev;
				continue;
			}
		}
		// Changed here since the loop above: the next pass sends it first.
		if (changed.has(id)) continue;
		const game = await fromBody(doc.body, id);
		if (!game || changed.has(id)) continue;
		await device.write(game);
		games[id] = { rev: doc.rev, sig: signature(game) };
		moved.push(id);
	}

	for (const [id, entry] of Object.entries(games)) {
		const rev = account.deletedRev(id);
		if (entry.aside || rev === undefined || rev <= entry.rev) continue;
		if (account.waiting(id) || changed.has(id)) continue;
		if (here.has(id)) {
			await device.delete(id);
			moved.push(id);
		}
		delete games[id];
	}
	return moved;
}
