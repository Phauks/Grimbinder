/**
 * The room's open table on this device (core/open-table): what the room says is on it, and what
 * this person does there. A move shows here at once and goes to the room, whose answer is what
 * stands; when the room turned it down, it sends the whole table again.
 */
import { MAX_LOG, type TableAct, type TableLine } from '#lib/core/open-table/acts.ts';
import {
	TABLE_SIZE,
	type OwnPiece,
	type ShownPiece,
	type Size
} from '#lib/core/open-table/pieces.ts';
import type { HandCounts, TableServerMessage } from '#lib/core/sync/room-table.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';

/** How often the others are told where a piece is while it is dragged. */
const HOLD_EVERY_MS = 150;
/** How long someone's name stays marked after they did something. */
const ACTING_MS = 2_000;

/** A piece someone else is holding, and where. */
interface Held {
	by: string;
	x: number;
	y: number;
}

/** Never changed in place: each change makes the next one. */
const asMap = (pieces: Iterable<ShownPiece>): Map<string, ShownPiece> =>
	new Map([...pieces].map((piece) => [piece.id, piece]));

export class TableLink {
	/** Every piece by its id; none while the room hasn't said. */
	pieces = $state.raw<ReadonlyMap<string, ShownPiece>>();
	/** How big it is, and what it was opened from, when it was. */
	size = $state.raw<Size>(TABLE_SIZE);
	name = $state<string>();
	/** The oldest line first. */
	log = $state.raw<readonly TableLine[]>([]);
	held = $state.raw<Readonly<Record<string, Held>>>({});
	/** This person's own hand, and how many everyone has in theirs. */
	hand = $state.raw<readonly OwnPiece[]>([]);
	hands = $state.raw<HandCounts>({});
	/** What they saw on looking inside a pile or a bag, until they are done looking. */
	inside = $state.raw<{ id: string; rev: number; pieces: readonly OwnPiece[] }>();
	/** Who did something just now, by member id. */
	acting = $state<string>();
	#seq = 0;
	#heldAt = 0;
	#quiet: ReturnType<typeof setTimeout> | undefined;
	readonly #player: RoomPlayer;

	constructor(player: RoomPlayer) {
		this.#player = player;
		player.onTable = (message) => this.#receive(message);
	}

	/** Asks the room for the whole table: on coming to it, and each time the connection is back. */
	load(): void {
		this.#player.send({ type: 'table-get' });
	}

	stop(): void {
		clearTimeout(this.#quiet);
		this.#player.onTable = undefined;
	}

	/** False when this device is cut off from the room, so nothing was done. */
	act(act: TableAct): boolean {
		if (!this.#player.send({ type: 'table-act', act })) return false;
		const piece = act.do === 'move' ? this.pieces?.get(act.id) : undefined;
		if (act.do === 'move' && piece) {
			const top = Math.max(...[...this.pieces!.values()].map((p) => p.z));
			const moved = { ...piece, x: act.x, y: act.y, z: top + 1 };
			this.pieces = asMap(this.pieces!.values()).set(act.id, moved);
		}
		return true;
	}

	/** Shows the others where a piece this person drags is now. */
	hold(id: string, x: number, y: number): void {
		const now = Date.now();
		if (now - this.#heldAt < HOLD_EVERY_MS) return;
		this.#heldAt = now;
		this.#player.send({ type: 'table-hold', id, x, y });
	}

	#receive(message: TableServerMessage): void {
		if (message.type === 'table-all') {
			this.#seq = message.seq;
			this.pieces = asMap(message.pieces);
			this.size = message.size;
			this.name = message.name;
			this.log = message.log;
			this.hand = message.hand;
			this.hands = message.hands;
			this.held = {};
			// What was seen inside may be out of date now.
			this.inside = undefined;
			return;
		}
		if (message.type === 'table-inside') {
			const { id, rev, pieces } = message;
			this.inside = pieces.length ? { id, rev, pieces } : undefined;
			return;
		}
		if (message.type === 'table-hold') {
			const { id, by, x, y } = message;
			this.held = { ...this.held, [id]: { by, x, y } };
			this.#mark(by);
			return;
		}
		// One sent before the whole table was, or one after a change this device never got.
		if (!this.pieces || message.seq <= this.#seq) return;
		if (message.seq !== this.#seq + 1) return this.load();
		this.#seq = message.seq;
		const pieces = asMap(this.pieces.values());
		const held = { ...this.held };
		for (const id of message.gone) {
			pieces.delete(id);
			delete held[id];
		}
		for (const piece of message.set) {
			pieces.set(piece.id, piece);
			delete held[piece.id];
		}
		this.pieces = pieces;
		this.held = held;
		if (message.hands) this.hands = message.hands;
		if (message.hand) this.hand = message.hand;
		const kept = this.log.filter((line) => line.id !== message.undone);
		this.log = message.line ? [...kept, message.line].slice(-MAX_LOG) : kept;
		this.#mark(message.by);
	}

	#mark(by: string): void {
		this.acting = by;
		clearTimeout(this.#quiet);
		this.#quiet = setTimeout(() => (this.acting = undefined), ACTING_MS);
	}
}
