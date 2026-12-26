/**
 * The open table in a room (core/open-table), kept apart from the room: each piece and each line
 * of the log is a stored value of its own, so a move writes and sends only the piece that moved.
 * A device is sent the side of a piece that is up, never what is under it, and its own hand alone.
 */
import {
	changedTable,
	readTableAct,
	shownLine,
	type OpenTable,
	type TableChange,
	type TableDone
} from '../src/lib/core/open-table/acts.ts';
import {
	handOf,
	insideOf,
	onTable,
	shownPiece,
	type Piece
} from '../src/lib/core/open-table/pieces.ts';
import { actAtTable } from '../src/lib/core/open-table/play.ts';
import type { ClientMessage, RoomState } from '../src/lib/core/sync/room.ts';
import { numberedNames } from '../src/lib/core/sync/room-names.ts';
import type {
	HandCounts,
	TableMessage,
	TableServerMessage
} from '../src/lib/core/sync/room-table.ts';
import { presentMembers, send, sendText, type Attachment } from './room-sockets.ts';

const PREFIX = 'table:';
const HEAD = `${PREFIX}head`;
const PIECE = `${PREFIX}piece:`;
const LINE = `${PREFIX}line:`;
/** Lines are read back in the order they were written. */
const lineKey = (seq: number) => `${LINE}${String(seq).padStart(12, '0')}`;
/** Cloudflare's limit on the keys of one write. */
const KEYS_AT_ONCE = 128;

interface Head {
	/** The table these pieces are on (`RoomLobby.table`). */
	id: string;
	seq: number;
}

/** A line as it is stored, with the key it is under. */
type Kept = Map<string, string>;

export const isTableMessage = (message: ClientMessage): message is TableMessage =>
	message.type === 'table-get' || message.type === 'table-act' || message.type === 'table-hold';

/** From the platform's own source of chance, as cards are dealt by it. */
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

const onTheTable = (piece: Piece) => piece.holder === undefined;

function handCounts(table: OpenTable): HandCounts {
	const counts: HandCounts = {};
	for (const { holder } of table.pieces.values())
		if (holder !== undefined) counts[holder] = (counts[holder] ?? 0) + 1;
	return counts;
}

export class RoomTable {
	readonly #ctx: DurableObjectState;
	#id: string | undefined;
	/** Whether what is stored has been looked at since the room woke. */
	#looked = false;
	#table: OpenTable = { seq: 0, pieces: new Map(), log: [] };
	/** Each line's stored key, by the line's id. */
	#lineKeys: Kept = new Map();

	constructor(ctx: DurableObjectState) {
		this.#ctx = ctx;
	}

	/** What someone at the table does; nothing when the room has no table, or they no name in it. */
	async receive(
		ws: WebSocket,
		who: Attachment,
		message: TableMessage,
		room: RoomState
	): Promise<void> {
		const id = room.lobby?.open ? room.lobby.table : undefined;
		if (!id || who.role !== 'player') return;
		await this.#read(id);
		const by = who.memberId;
		if (message.type === 'table-get') return this.#tellAll(ws, by, id);
		const own = room.members.find((m) => m.memberId === by)?.name;
		if (!own) return;
		if (message.type === 'table-hold') return this.#hold(ws, by, message);
		const act = readTableAct(message.act);
		const present = presentMembers(this.#ctx);
		const named = room.members.filter((m) => m.name && present.has(m.memberId));
		const before = this.#table;
		const change =
			act &&
			actAtTable(before, act, {
				member: by,
				name: numberedNames(room, present)[by] ?? own,
				people: named.map((m) => m.memberId),
				id: () => crypto.randomUUID(),
				now: Date.now(),
				random
			});
		// The device showed it done already, so it is told how the table really stands.
		if (!change) return this.#tellAll(ws, by, id);
		const next = changedTable(this.#table, change);
		await this.#store(id, next, change.set, change.gone);
		this.#tellChange(by, before, next, change);
		// Whoever looked, or took one of those they saw, sees what is in there now.
		if (act.do === 'look' || act.do === 'pick') this.#tellInside(ws, act.id);
	}

	/** Tells every device what changed, and those whose hand it changed how that is now. */
	#tellChange(by: string, before: OpenTable, next: OpenTable, change: TableChange): void {
		const were = [...change.gone, ...change.set.map(({ id }) => id)].flatMap(
			(id) => before.pieces.get(id) ?? []
		);
		const hands = new Set([...were, ...change.set].flatMap(({ holder }) => holder ?? []));
		// One that went into a hand is gone from the table, and nobody hears of one in a hand.
		const gone = were.filter(onTheTable).filter(({ id }) => {
			const now = next.pieces.get(id);
			return !now || !onTheTable(now);
		});
		const message: TableServerMessage = {
			type: 'table-change',
			seq: next.seq,
			by,
			set: change.set.filter(onTheTable).map(shownPiece),
			gone: gone.map(({ id }) => id),
			...(change.line ? { line: shownLine(change.line) } : {}),
			...(change.undone ? { undone: change.undone } : {}),
			...(hands.size ? { hands: handCounts(next) } : {})
		};
		const text = JSON.stringify(message);
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role !== 'player') continue;
			if (hands.has(who.memberId))
				send(socket, { ...message, hand: handOf(next.pieces.values(), who.memberId) });
			else sendText(socket, text);
		}
	}

	#tellInside(ws: WebSocket, id: string): void {
		const piece = this.#table.pieces.get(id);
		const pieces = piece ? insideOf(piece) : [];
		send(ws, { type: 'table-inside', id, rev: piece?.rev ?? 0, pieces });
	}

	/** The room has this table now, or none: the pieces of any other go. */
	async keepOnly(id: string | undefined): Promise<void> {
		if (this.#looked && this.#id === id) return;
		await this.#read(id);
	}

	async #clear(): Promise<void> {
		this.#table = { seq: 0, pieces: new Map(), log: [] };
		this.#lineKeys = new Map();
		const keys = [...(await this.#ctx.storage.list({ prefix: PREFIX })).keys()];
		await this.#delete(keys);
	}

	/** Reads the table once after the room wakes; the pieces of an earlier table go. */
	async #read(id: string | undefined): Promise<void> {
		if (this.#looked && this.#id === id) return;
		const head = await this.#ctx.storage.get<Head>(HEAD);
		this.#looked = true;
		this.#id = id;
		if (!head) return;
		if (head.id !== id) return this.#clear();
		const pieces = await this.#ctx.storage.list<Piece>({ prefix: PIECE });
		const lines = await this.#ctx.storage.list<TableDone>({ prefix: LINE });
		this.#lineKeys = new Map([...lines].map(([key, line]) => [line.id, key]));
		this.#table = {
			seq: head.seq,
			pieces: new Map([...pieces.values()].map((piece) => [piece.id, piece])),
			log: [...lines.values()]
		};
	}

	async #store(id: string, next: OpenTable, set: Piece[], gone: string[]): Promise<void> {
		const entries: Record<string, unknown> = { [HEAD]: { id, seq: next.seq } satisfies Head };
		for (const piece of set) entries[PIECE + piece.id] = piece;
		const lines: Kept = new Map();
		for (const line of next.log) {
			const known = this.#lineKeys.get(line.id);
			const key = known ?? lineKey(next.seq);
			lines.set(line.id, key);
			if (!known) entries[key] = line;
		}
		const old = [...this.#lineKeys].filter(([line]) => !lines.has(line)).map(([, key]) => key);
		// Kept in memory first: another message may be read while this one is being stored.
		this.#table = next;
		this.#lineKeys = lines;
		await Promise.all([
			this.#put(Object.entries(entries)),
			this.#delete([...gone.map((piece) => PIECE + piece), ...old])
		]);
	}

	async #put(entries: [string, unknown][]): Promise<void> {
		for (let i = 0; i < entries.length; i += KEYS_AT_ONCE)
			await this.#ctx.storage.put(Object.fromEntries(entries.slice(i, i + KEYS_AT_ONCE)));
	}

	async #delete(keys: string[]): Promise<void> {
		for (let i = 0; i < keys.length; i += KEYS_AT_ONCE)
			await this.#ctx.storage.delete(keys.slice(i, i + KEYS_AT_ONCE));
	}

	#tellAll(ws: WebSocket, member: string, table: string): void {
		const { seq, pieces, log } = this.#table;
		send(ws, {
			type: 'table-all',
			table,
			seq,
			pieces: [...pieces.values()].filter(onTheTable).map(shownPiece),
			log: log.map(shownLine),
			hands: handCounts(this.#table),
			hand: handOf(pieces.values(), member)
		});
	}

	/** Passes on where a piece is while it is held, to everyone but who holds it. */
	#hold(ws: WebSocket, by: string, message: Extract<TableMessage, { type: 'table-hold' }>): void {
		const { id, x, y } = message;
		const piece = typeof id === 'string' ? this.#table.pieces.get(id) : undefined;
		if (!piece || !onTheTable(piece) || piece.locked || !Number.isFinite(x) || !Number.isFinite(y))
			return;
		this.#tell({ type: 'table-hold', by, id: piece.id, ...onTable(x as number, y as number) }, ws);
	}

	#tell(message: TableServerMessage, except?: WebSocket): void {
		const text = JSON.stringify(message);
		for (const socket of this.#ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role === 'player' && socket !== except) sendText(socket, text);
		}
	}
}
