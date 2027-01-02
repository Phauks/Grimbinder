/** What a device is sent of pieces its person can't see, as the table's settings say (known.ts). */
import { closedTo, isIn, keptFrom, type Hiding } from './hidden-areas.ts';
import { HANDS_KNOWN, KNOWN, type AreaKnown, type Known } from './known.ts';
import {
	hasBack,
	onTheTable,
	shownPiece,
	shownSides,
	type OwnPiece,
	type Piece,
	type PieceFace,
	type PieceShape,
	type ShownPiece,
	type Size
} from './pieces.ts';
import type { ScriptButton } from './script-buttons.ts';

/** Pieces with the same back. */
export interface HeldKind {
	shape: PieceShape;
	size?: Size;
	square?: true;
	/** Empty when its back would give its front away, or it has none. */
	back: PieceFace;
	count: number;
}

/** What people are told of someone's hand, or of what is in a hidden area. */
export interface Held {
	count: number;
	/** Sorted by what they are, so their order says nothing. */
	kinds?: HeldKind[];
	/** Every front, of a hand that is open. */
	pieces?: OwnPiece[];
}

/** How many a piece is here: a pile's cards are counted, and a bag is one whatever is in it. */
const manyOf = ({ shape, pile }: Piece) => (shape === 'bag' ? 1 : pile.length);

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/** The back as it may be told: one like the front, or with its words or its picture, is no back. */
function backOf({ shape }: Piece, { front, back }: Piece['pile'][number]): PieceFace {
	const { about: _about, ...shown } = back;
	void _about;
	const tells =
		same(back, front) ||
		(!!back.words && back.words === front.words) ||
		(!!back.picture && same(back.picture, front.picture));
	return hasBack(shape) && !tells ? shown : {};
}

function kindsOf(pieces: readonly Piece[]): HeldKind[] {
	const kinds = new Map<string, HeldKind>();
	for (const piece of pieces) {
		const { shape, size, square } = piece;
		const cut = { ...(size ? { size } : {}), ...(square ? { square } : {}) };
		for (const sides of shape === 'bag' ? piece.pile.slice(0, 1) : piece.pile) {
			const kind = { shape, ...cut, back: backOf(piece, sides) };
			const key = JSON.stringify(kind);
			kinds.set(key, { ...kind, count: (kinds.get(key)?.count ?? 0) + 1 });
		}
	}
	return [...kinds].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, kind]) => kind);
}

/** What may be told of these pieces, which are out of sight; none when it is nothing. */
export function told(pieces: readonly Piece[], known: Known): Held | undefined {
	if (known === 'nothing') return undefined;
	return {
		count: pieces.reduce((sum, piece) => sum + manyOf(piece), 0),
		...(known === 'kinds' ? { kinds: kindsOf(pieces) } : {}),
		...(known === 'all' ? { pieces: pieces.map(shownSides) } : {})
	};
}

/** What everyone is told of each hand, by member id; of one with nothing in it, nothing. */
export function toldHands(pieces: Iterable<Piece>, known = HANDS_KNOWN): Record<string, Held> {
	const hands = Map.groupBy(
		[...pieces].filter(({ holder }) => holder !== undefined).sort((a, b) => a.z - b.z),
		({ holder }) => holder!
	);
	return Object.fromEntries(
		[...hands].flatMap(([member, held]) => {
			const hand = told(held, known);
			return hand ? [[member, hand]] : [];
		})
	);
}

const rank = (known: AreaKnown = 'nothing') => KNOWN.indexOf(known);

/**
 * What this member is told of each hidden area they don't see into, by its id. A piece that is in
 * several of those is told of as the strictest of them allows.
 */
export function toldAreas(
	hiding: Hiding,
	member: string | undefined,
	pieces: Iterable<Piece>
): Record<string, Held> {
	const closed = closedTo(hiding, member);
	if (!closed.some(({ known }) => rank(known))) return {};
	const lying = [...pieces].filter(({ holder }) => holder === undefined);
	return Object.fromEntries(
		closed.flatMap((area) => {
			const own = lying.filter(
				(piece) =>
					isIn(piece, area) &&
					closed.every((other) => rank(other.known) >= rank(area.known) || !isIn(piece, other))
			);
			const held = told(own, area.known ?? 'nothing');
			return held ? [[area.id, held]] : [];
		})
	);
}

/** What of a table can be seen and told of it. */
export interface SeenTable {
	/** Those on the table and in no area that is closed to them, each with the side that is up. */
	pieces: ShownPiece[];
	/** What is told of each hand, by member id. */
	hands: Record<string, Held>;
	/** What is told of each hidden area they don't see into, by its id. */
	areas: Record<string, Held>;
}

/**
 * All that this member may know of the pieces of a table but their own hand, or with no member
 * what someone who isn't at the table may, such as who watches it on a stream.
 */
export function seenTable(
	table: Hiding & { pieces: ReadonlyMap<string, Piece>; handsKnown?: Known },
	member?: string
): SeenTable {
	const pieces = [...table.pieces.values()];
	const kept = keptFrom(table, member);
	return {
		pieces: pieces.filter((piece) => onTheTable(piece) && !kept(piece)).map(shownPiece),
		hands: toldHands(pieces, table.handsKnown),
		areas: toldAreas(table, member, pieces)
	};
}

/** The scripts' buttons this member may see: none on a piece that is kept from them. */
export function seenButtons(
	buttons: readonly ScriptButton[],
	table: Hiding & { pieces: ReadonlyMap<string, Piece> },
	member?: string
): readonly ScriptButton[] {
	if (!table.hidden?.length) return buttons;
	const kept = keptFrom(table, member);
	return buttons.filter(({ on, x, y }) => {
		const piece = on === undefined ? { x, y } : table.pieces.get(on);
		return !piece || !kept(piece);
	});
}

/** Whether this member is told anything of this piece: that it is there, if no more. */
export function knowsOf(
	hiding: Hiding & { handsKnown?: Known },
	member: string
): (piece: Piece) => boolean {
	const silent = closedTo(hiding, member).filter(({ known }) => !rank(known));
	const { handsKnown = HANDS_KNOWN } = hiding;
	return (piece) =>
		piece.holder === undefined
			? !silent.some((area) => isIn(piece, area))
			: piece.holder === member || handsKnown !== 'nothing';
}
