/**
 * The open table in a room (core/open-table), kept apart from the room: each piece and each line
 * of the log is a stored value of its own, so a move writes and sends only the piece that moved.
 * A device is sent the side of a piece that is up, and never what is under it.
 */
import {
	actAtTable,
	changedTable,
	readTableAct,
	shownLine,
	type OpenTable,
	type TableDone
} from '../src/lib/core/open-table/acts.ts';
import { onTable, shownPiece, type Piece } from '../src/lib/core/open-table/pieces.ts';
import type { ClientMessage, RoomState } from '../src/lib/core/sync/room.ts';
import { numberedNames } from '../src/lib/core/sync/room-names.ts';
import type { TableMessage, TableServerMessage } from '../src/lib/core/sync/room-table.ts';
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
		if (message.type === 'table-get') return this.#tellAll(ws, id);
		const by = who.memberId;
		const own = room.members.find((m) => m.memberId === by)?.name;
		if (!own) return;
		if (message.type === 'table-hold') return this.#hold(ws, by, message);
		const act = readTableAct(message.act);
		const name = numberedNames(room, presentMembers(this.#ctx))[by] ?? own;
		const change = act && actAtTable(this.#table, act, name, () => crypto.randomUUID(), Date.now());
		// The device showed it done already, so it is told how the table really stands.
		if (!change) return this.#tellAll(ws, id);
		const next = changedTable(this.#table, change);
		await this.#store(id, next, change.set, change.gone);
		this.#tell({
			type: 'table-change',
			seq: next.seq,
			by,
			set: change.set.map(shownPiece),
			gone: change.gone,
			...(change.line ? { line: shownLine(change.line) } : {}),
			...(change.undone ? { undone: change.undone } : {})
		});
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
			this.#ctx.storage.put(entries),
			this.#delete([...gone.map((piece) => PIECE + piece), ...old])
		]);
	}

	async #delete(keys: string[]): Promise<void> {
		for (let i = 0; i < keys.length; i += KEYS_AT_ONCE)
			await this.#ctx.storage.delete(keys.slice(i, i + KEYS_AT_ONCE));
	}

	#tellAll(ws: WebSocket, table: string): void {
		const { seq, pieces, log } = this.#table;
		send(ws, {
			type: 'table-all',
			table,
			seq,
			pieces: [...pieces.values()].map(shownPiece),
			log: log.map(shownLine)
		});
	}

	/** Passes on where a piece is while it is held, to everyone but who holds it. */
	#hold(ws: WebSocket, by: string, message: Extract<TableMessage, { type: 'table-hold' }>): void {
		const { id, x, y } = message;
		const piece = typeof id === 'string' ? this.#table.pieces.get(id) : undefined;
		if (!piece || piece.locked || !Number.isFinite(x) || !Number.isFinite(y)) return;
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
