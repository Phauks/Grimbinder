/**
 * An open table (core/open-table) as the page it is streamed through is told of it (plan M227): as
 * someone who stands by and plays no part sees it. The sides that are up, how many are in each pile
 * and how many each person holds; never a hand, what is inside or under anything, or the log.
 */
import { textHash } from '../text/hash.ts';
import type { ShownPiece, Size } from '../open-table/pieces.ts';
import type { RoomMember, RoomState } from '../sync/room.ts';

/** How many pieces each person holds, by their seat on the stream; nobody with none. */
export type StreamHands = Record<string, number>;

export type StreamTableMessage =
	/** The whole of it: as the page opens, and when another game is put on the table. */
	| { type: 'stream-table'; size: Size; pieces: ShownPiece[]; hands: StreamHands }
	/** What one move changed; `hands` whole when it changed them. */
	| { type: 'stream-table-change'; set: ShownPiece[]; gone: string[]; hands?: StreamHands }
	/** Where a piece is while someone moves it. */
	| { type: 'stream-table-hold'; id: string; x: number; y: number };

/** The table as the page keeps it from what it is told. */
export interface StreamedTable {
	size: Size;
	/** By id; one being moved is where it is held. */
	pieces: ReadonlyMap<string, ShownPiece>;
	hands: StreamHands;
}

/** The table once the page has heard this; none before the whole of it has come. */
export function heardTable(
	table: StreamedTable | undefined,
	message: StreamTableMessage
): StreamedTable | undefined {
	if (message.type === 'stream-table') {
		const { size, pieces, hands } = message;
		return { size, pieces: new Map(pieces.map((piece) => [piece.id, piece])), hands };
	}
	if (!table) return undefined;
	const pieces = new Map(table.pieces);
	if (message.type === 'stream-table-hold') {
		const { id, x, y } = message;
		const piece = pieces.get(id);
		if (!piece) return table;
		pieces.set(id, { ...piece, x, y });
		return { ...table, pieces };
	}
	for (const id of message.gone) pieces.delete(id);
	for (const piece of message.set) pieces.set(piece.id, piece);
	return { ...table, pieces, hands: message.hands ?? table.hands };
}

/** The table the room's people are at; none while a game of ours is being played. */
export const streamedTable = ({ lobby }: RoomState): string | undefined =>
	lobby?.open ? lobby.table : undefined;

/**
 * Someone's seat on the stream of a table, which has none of its own. Not their id in the room, by
 * which whoever said no could be told apart.
 */
export const tableSeatId = (table: string, memberId: string): string =>
	textHash(`${table} ${memberId}`);

/** Everyone at the table, in the order they came to the room. */
export const tablePeople = (room: RoomState): RoomMember[] =>
	room.members.filter((member) => member.name);

/** `counts` by member, as the stream has them. */
export const streamHands = (table: string, counts: Readonly<Record<string, number>>): StreamHands =>
	Object.fromEntries(
		Object.entries(counts).map(([member, count]) => [tableSeatId(table, member), count])
	);
