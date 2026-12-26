/**
 * What people do at the open table (pieces.ts): the room server applies each act to the table it
 * holds, and tells the devices only what changed.
 */
import {
	canStack,
	faceUp,
	MAX_COPIES,
	MAX_PIECES,
	MAX_WORDS,
	onTable,
	PIECE_SHAPES,
	PIECE_SIZE,
	type Piece,
	type PieceFace,
	type PieceShape,
	type PieceSides
} from './pieces.ts';

export type TableAct =
	| {
			do: 'add';
			shape: PieceShape;
			words: string;
			colour: string;
			count: number;
			x: number;
			y: number;
	  }
	/** Puts a piece down, on the pile `onto` when it is let go over one. */
	| { do: 'move'; id: string; x: number; y: number; onto?: string }
	/** Turns the whole pile over, so its bottom is its top. */
	| { do: 'turn-over'; id: string }
	/** A quarter turn clockwise. */
	| { do: 'rotate'; id: string }
	/** Takes the top one off a pile, and puts it down beside it. */
	| { do: 'take'; id: string }
	| { do: 'lock'; id: string; on: boolean }
	| { do: 'remove'; id: string }
	/** Takes back the last thing anyone did. */
	| { do: 'undo' };

export type TableDeed = Exclude<TableAct['do'], 'undo'> | 'stack' | 'unlock';

/** A line of the table's log, as everyone may read it. */
export interface TableLine {
	id: string;
	/** Who did it, by name, as they were called then. */
	by: string;
	at: number;
	did: TableDeed;
	shape: PieceShape;
	/** The words on the side everyone could see; none for a piece face down, or with none on it. */
	words?: string;
	/** How many it was of, when more than one. */
	count?: number;
}

/** A line with what it takes to undo it: the pieces as they were, and the ones it added. */
export interface TableDone extends TableLine {
	before: Piece[];
	added: string[];
}

/** The lines the log keeps, so also how far back Undo goes. */
export const MAX_LOG = 40;

export interface OpenTable {
	/** Counts the changes, so a device knows when it missed one. */
	seq: number;
	pieces: ReadonlyMap<string, Piece>;
	/** The oldest first. */
	log: readonly TableDone[];
}

/** What one act changed. */
export interface TableChange {
	set: Piece[];
	gone: string[];
	/** The line it wrote, or the one an undo took out. */
	line?: TableDone;
	undone?: string;
}

const isId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value);
const isNumber = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

/** An act as a device sent it, checked for its shape; none when it isn't one. */
export function readTableAct(raw: unknown): TableAct | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const act = raw as Record<string, unknown>;
	if (act.do === 'undo') return { do: 'undo' };
	if (act.do === 'add') {
		const { words, colour, count, x, y } = act;
		const shape = PIECE_SHAPES.find((s) => s === act.shape);
		if (!shape || typeof words !== 'string' || words.length > MAX_WORDS) return undefined;
		if (typeof colour !== 'string' || !/^#[0-9a-f]{6}$/.test(colour)) return undefined;
		if (!isNumber(count) || !Number.isInteger(count) || count < 1 || count > MAX_COPIES)
			return undefined;
		if (!isNumber(x) || !isNumber(y)) return undefined;
		return { do: 'add', shape, words: words.trim(), colour, count, ...onTable(x, y) };
	}
	if (!isId(act.id)) return undefined;
	const { id } = act;
	switch (act.do) {
		case 'move':
			if (!isNumber(act.x) || !isNumber(act.y)) return undefined;
			return {
				do: 'move',
				id,
				...onTable(act.x, act.y),
				...(isId(act.onto) ? { onto: act.onto } : {})
			};
		case 'lock':
			return typeof act.on === 'boolean' ? { do: 'lock', id, on: act.on } : undefined;
		case 'turn-over':
		case 'rotate':
		case 'take':
		case 'remove':
			return { do: act.do, id };
	}
	return undefined;
}

/** What is on each side of a new piece: a card has a plain back, the rest are the same colour. */
function newSides(shape: PieceShape, words: string, colour: string): PieceSides {
	const front: PieceFace = { colour, ...(words ? { words } : {}) };
	return { front, back: shape === 'card' ? {} : { colour } };
}

/** A pile turned over is upside down too, so what was at its bottom is on top. */
function turnedOver(piece: Piece): Piece {
	const { down, ...rest } = piece;
	return { ...rest, ...(down ? {} : { down: true as const }), pile: piece.pile.toReversed() };
}

/**
 * The table after `act`, or none where it changes nothing: a piece that has gone, a locked one, a
 * table that is full. `by` is a name, `id` makes a new piece's id and `now` dates the line.
 */
export function actAtTable(
	table: OpenTable,
	act: TableAct,
	by: string,
	id: () => string,
	now: number
): TableChange | undefined {
	if (act.do === 'undo') {
		const last = table.log.at(-1);
		return last && { set: last.before, gone: last.added, undone: last.id };
	}
	const top = Math.max(0, ...[...table.pieces.values()].map((p) => p.z)) + 1;
	/** The change with its line, about `of` as everyone saw it. */
	const done = (
		did: TableDeed,
		of: Piece,
		{
			before,
			set = [],
			gone = [],
			added = [],
			count = of.pile.length
		}: Partial<TableChange> & {
			before: Piece[];
			added?: string[];
			count?: number;
		}
	): TableChange => {
		const { words } = faceUp(of);
		const line: TableDone = {
			id: id(),
			by,
			at: now,
			did,
			shape: of.shape,
			...(words ? { words } : {}),
			...(count > 1 ? { count } : {}),
			before,
			added
		};
		return { set, gone, line };
	};

	if (act.do === 'add') {
		if (table.pieces.size >= MAX_PIECES) return undefined;
		const { shape, words, colour, count, x, y } = act;
		// A board is never in a pile.
		const pile = Array.from({ length: shape === 'board' ? 1 : count }, () =>
			newSides(shape, words, colour)
		);
		const piece: Piece = { id: id(), shape, x, y, z: top, turn: 0, pile };
		return done('add', piece, { before: [], set: [piece], added: [piece.id] });
	}

	const piece = table.pieces.get(act.id);
	if (!piece) return undefined;
	const before = [piece];
	switch (act.do) {
		case 'move': {
			if (piece.locked) return undefined;
			const onto = act.onto === undefined ? undefined : table.pieces.get(act.onto);
			if (onto && canStack(sizeOf(piece), sizeOf(onto))) {
				// It lies the way the pile it joins does.
				const joining = !!piece.down === !!onto.down ? piece : turnedOver(piece);
				const pile = [...onto.pile, ...joining.pile];
				return done('stack', piece, {
					before: [piece, onto],
					set: [{ ...onto, z: top, pile }],
					gone: [piece.id]
				});
			}
			return done('move', piece, { before, set: [{ ...piece, x: act.x, y: act.y, z: top }] });
		}
		case 'turn-over': {
			const over = turnedOver(piece);
			// The line names what everyone sees now, never what has just been hidden.
			return done('turn-over', over, { before, set: [over] });
		}
		case 'rotate':
			return done('rotate', piece, { before, set: [{ ...piece, turn: (piece.turn + 1) % 4 }] });
		case 'take': {
			if (piece.pile.length < 2 || table.pieces.size >= MAX_PIECES) return undefined;
			const { width } = PIECE_SIZE[piece.shape];
			const right = onTable(piece.x + width * 1.1, piece.y);
			const place = right.x - piece.x < width ? onTable(piece.x - width * 1.1, piece.y) : right;
			const { locked: _locked, ...rest } = piece;
			void _locked;
			const one: Piece = { ...rest, id: id(), ...place, z: top, pile: piece.pile.slice(-1) };
			return done('take', one, {
				before,
				set: [{ ...piece, pile: piece.pile.slice(0, -1) }, one],
				added: [one.id]
			});
		}
		case 'lock': {
			if (!!piece.locked === act.on) return undefined;
			const { locked: _locked, ...rest } = piece;
			void _locked;
			return done(act.on ? 'lock' : 'unlock', piece, {
				before,
				set: [act.on ? { ...rest, locked: true } : rest]
			});
		}
		case 'remove':
			return piece.locked ? undefined : done('remove', piece, { before, gone: [piece.id] });
	}
}

const sizeOf = ({ id, shape, pile }: Piece) => ({ id, shape, count: pile.length });

/** The table with a change made to it. */
export function changedTable(table: OpenTable, change: TableChange): OpenTable {
	const pieces = new Map(table.pieces);
	for (const id of change.gone) pieces.delete(id);
	for (const piece of change.set) pieces.set(piece.id, piece);
	const kept = table.log.filter((line) => line.id !== change.undone);
	const log = change.line ? [...kept, change.line].slice(-MAX_LOG) : kept;
	return { seq: table.seq + 1, pieces, log };
}

/** The line without what undoes it, which holds the hidden sides of its pieces. */
export function shownLine(line: TableDone): TableLine {
	const { id, by, at, did, shape, words, count } = line;
	return { id, by, at, did, shape, ...(words ? { words } : {}), ...(count ? { count } : {}) };
}
