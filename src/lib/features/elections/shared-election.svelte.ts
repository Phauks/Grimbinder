/**
 * An election game run on this one device, passed round the table (Trevor, 2026-12-18: one of
 * the ways to play, beside each player's own device): the game, how many players have seen
 * their role, and who holds the device now. Kept in localStorage so a reload carries on; a
 * record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { countGame } from '#lib/features/errors/counts.ts';
import {
	act,
	readElectionGame,
	startGame,
	type Action,
	type ElectionGame,
	type Random
} from '#lib/core/elections/game.ts';
import { electionResult } from '#lib/features/history/table-games.ts';
import { electionGame } from '#lib/features/modes/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export interface SharedElection {
	game: ElectionGame;
	/** Players who have seen their role, in seat order; play starts once all have. */
	seen: number;
	/** The seat holding the device past its gate, until it hands it on. */
	holder?: number;
}

const gameKey = (id: string) => `grim-games:${id}-shared:v1`;
const setupKey = (id: string) => `grim-games:${id}-players:v1`;

function readShared(raw: unknown, id: string): SharedElection | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const record = raw as Partial<SharedElection>;
	const game = readElectionGame(record.game);
	if (!game || game.game !== id || typeof record.seen !== 'number') return undefined;
	const holder = typeof record.holder === 'number' ? record.holder : undefined;
	return { game, seen: record.seen, ...(holder === undefined ? {} : { holder }) };
}

const random: Random = () => Math.random();

export class SharedElectionStore {
	readonly id: string;
	#shared = $state.raw<SharedElection | undefined>();

	constructor(id: string) {
		this.id = id;
		this.#shared = readShared(readStored(gameKey(id)), id);
	}

	get shared(): SharedElection | undefined {
		return this.#shared;
	}

	/** The names New game last started with, for the next one. */
	lastPlayers(): string[] {
		const raw = readStored(setupKey(this.id));
		return Array.isArray(raw) && raw.every((n) => typeof n === 'string')
			? (raw as string[]).filter((name) => name.trim())
			: [];
	}

	/** New game's Keep seats off: the next game starts with no players. */
	forgetPlayers(): void {
		writeStored(setupKey(this.id), []);
	}

	start(names: string[]): void {
		const rules = electionGame(this.id);
		if (!rules) return;
		writeStored(setupKey(this.id), names);
		this.#set({ game: startGame(rules, names, random), seen: 0 });
		countGame('game-started');
	}

	/** Ends the game on this device, so its screen offers a new one. */
	clear(): void {
		this.#set(undefined);
	}

	seenRole(): void {
		if (this.#shared) this.#set({ ...this.#shared, seen: this.#shared.seen + 1 });
	}

	/** The seat past the gate holds the device. */
	hold(seat: number): void {
		if (this.#shared) this.#set({ ...this.#shared, holder: seat });
	}

	/** The holder acts; it keeps the device only while it must act again. */
	act(action: Action): void {
		const shared = this.#shared;
		if (!shared || shared.holder === undefined) return;
		const next = act(shared.game, shared.holder, action, random);
		if (typeof next === 'string') return;
		this.#set({ game: next, seen: shared.seen, holder: shared.holder });
	}

	#set(shared: SharedElection | undefined): void {
		// A game that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#shared?.game, shared?.game, electionResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay(this.id, shared?.game, electionResult);
		this.#shared = shared;
		writeStored(gameKey(this.id), shared);
	}
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, SharedElectionStore> = {};

/** This device's store for a game, made once. */
export function sharedElection(id: string): SharedElectionStore {
	return (stores[id] ??= new SharedElectionStore(id));
}
