/**
 * A room map (plan M105, Trevor 2026-12-17: "designate a space as a couch for example, or a
 * chair ... so that the grim is more reflective of the game space"): the furniture people sit
 * on, drawn faintly under the seats. A piece with places (a couch, a chair) holds seats; a
 * seat sitting in a place moves with its piece (`SeatLayout.sits`, seat-layout.ts).
 *
 * Only where things are drawn: the seating order (who neighbours whom) is game data and never
 * changes here. Pieces are placed in % of the board and sized in hundredths of its shorter
 * side, so a piece keeps its shape on any board and only the board's shape (width ÷ height)
 * is needed to work out where its places are. Pure TypeScript with no game imports.
 */

/** A point as percentages of the board's width and height (0 to 100). */
export interface MapPoint {
	x: number;
	y: number;
}

/** The board's size in pixels, or any box of its shape. */
export interface MapBoard {
	width: number;
	height: number;
}

export const PIECE_KINDS = ['couch', 'armchair', 'chair', 'cushion', 'table'] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

export interface Piece {
	id: string;
	kind: PieceKind;
	/** Its centre, in % of the board. */
	at: MapPoint;
	/** Degrees clockwise, in steps of `TURN_STEP`: 0 has its back at the top, facing down. */
	turn: number;
	/** Places to sit, side by side: only a couch has more than one. */
	places: number;
	/** What the table calls it ("Black couch"), if anything. */
	name?: string;
}

export interface RoomMap {
	pieces: readonly Piece[];
}

/** Where a seat sits: a piece's place, counted clockwise round the room for a piece facing in. */
export interface Sit {
	piece: string;
	place: number;
}

export const EMPTY_ROOM_MAP: RoomMap = { pieces: [] };

/** A turn of the Turn button. */
export const TURN_STEP = 45;
/** The most places on one couch. */
export const MAX_PLACES = 5;
const MIN_COUCH = 2;
const MAX_NAME = 40;

/** Sizes in hundredths of the board's shorter side ("units"). */
const PLACE = 15;
const DEPTH = 15;
const ARM = 3.5;
const BACK = 4;
const SIZES: Record<Exclude<PieceKind, 'couch' | 'armchair'>, [number, number]> = {
	chair: [12, 13],
	cushion: [12, 12],
	table: [30, 17]
};

/** One unit in pixels: a hundredth of the board's shorter side. */
export function mapUnit(board: MapBoard): number {
	return Math.max(0, Math.min(board.width, board.height)) / 100;
}

/** The space one place takes along a piece, in pixels: what a seat's token must fit in. */
export function placePitch(board: MapBoard): number {
	return PLACE * mapUnit(board);
}

/** A piece's width and depth, in units. */
export function pieceSize(piece: Pick<Piece, 'kind' | 'places'>): { width: number; depth: number } {
	if (piece.kind === 'couch' || piece.kind === 'armchair')
		return { width: piece.places * PLACE + 2 * ARM, depth: DEPTH };
	const [width, depth] = SIZES[piece.kind];
	return { width, depth };
}

/** The parts of a couch or armchair, in units: for drawing it. */
export const COUCH_PARTS = { arm: ARM, back: BACK, place: PLACE } as const;

/** How many places a piece of `kind` has when added. */
export function placesOf(kind: PieceKind): number {
	if (kind === 'couch') return 3;
	return kind === 'table' ? 0 : 1;
}

/** A piece's places, in % of the board, clockwise round the room for a piece facing in. */
export function placePoints(piece: Piece, board: MapBoard): MapPoint[] {
	const unit = mapUnit(board);
	if (!(unit > 0) || piece.places <= 0) return [];
	// Forward of the middle by half the back, so a seat sits on the cushions.
	const forward = piece.kind === 'cushion' ? 0 : BACK / 2;
	const th = (piece.turn * Math.PI) / 180;
	const points: MapPoint[] = [];
	for (let k = 0; k < piece.places; k++) {
		// Facing into the room, place 0 is the one a clockwise walk round the table meets first.
		const lx = (k - (piece.places - 1) / 2) * PLACE * unit;
		const ly = forward * unit;
		const x = lx * Math.cos(th) - ly * Math.sin(th);
		const y = lx * Math.sin(th) + ly * Math.cos(th);
		points.push({
			x: piece.at.x + (x / board.width) * 100,
			y: piece.at.y + (y / board.height) * 100
		});
	}
	return points;
}

/** The point of one place, or nothing when the map has no such piece or place. */
export function sitPoint(map: RoomMap, sit: Sit, board: MapBoard): MapPoint | undefined {
	const piece = map.pieces.find((p) => p.id === sit.piece);
	return piece ? placePoints(piece, board)[sit.place] : undefined;
}

/** Every place on the map, piece by piece in map order. */
export function allPlaces(map: RoomMap, board: MapBoard): (Sit & { at: MapPoint })[] {
	return map.pieces.flatMap((piece) =>
		placePoints(piece, board).map((at, place) => ({ piece: piece.id, place, at }))
	);
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** Rounds to one decimal place, so saved maps stay small and stable. */
const tidy = (n: number) => Math.round(n * 10) / 10;
const turnOf = (n: number) => (((Math.round(n / TURN_STEP) * TURN_STEP) % 360) + 360) % 360;

function nextId(map: RoomMap): string {
	let n = map.pieces.length + 1;
	while (map.pieces.some((p) => p.id === `p${n}`)) n++;
	return `p${n}`;
}

/** Adds a piece of `kind` at `at`; the new piece is the last one. */
export function addPiece(map: RoomMap, kind: PieceKind, at: MapPoint = { x: 50, y: 50 }): RoomMap {
	const piece: Piece = { id: nextId(map), kind, at: inside(at), turn: 0, places: placesOf(kind) };
	return { pieces: [...map.pieces, piece] };
}

function inside(at: MapPoint): MapPoint {
	return { x: tidy(clamp(at.x, 0, 100)), y: tidy(clamp(at.y, 0, 100)) };
}

function change(map: RoomMap, id: string, edit: (piece: Piece) => Piece): RoomMap {
	return { pieces: map.pieces.map((p) => (p.id === id ? edit(p) : p)) };
}

export function movePiece(map: RoomMap, id: string, at: MapPoint): RoomMap {
	return change(map, id, (p) => ({ ...p, at: inside(at) }));
}

/** Turns a piece one step clockwise. */
export function turnPiece(map: RoomMap, id: string): RoomMap {
	return change(map, id, (p) => ({ ...p, turn: turnOf(p.turn + TURN_STEP) }));
}

/** A couch's number of places, from 2 to `MAX_PLACES`; other pieces keep theirs. */
export function withPlaces(map: RoomMap, id: string, places: number): RoomMap {
	return change(map, id, (p) =>
		p.kind === 'couch' ? { ...p, places: clamp(Math.round(places), MIN_COUCH, MAX_PLACES) } : p
	);
}

/** Names a piece; an empty name takes the name away. */
export function namePiece(map: RoomMap, id: string, name: string): RoomMap {
	const trimmed = name.trim().slice(0, MAX_NAME);
	return change(map, id, (p) => {
		const unnamed = { ...p };
		delete unnamed.name;
		return trimmed ? { ...unnamed, name: trimmed } : unnamed;
	});
}

export function removePiece(map: RoomMap, id: string): RoomMap {
	return { pieces: map.pieces.filter((p) => p.id !== id) };
}

/** Whether `sit` names a place the map has. */
export function hasPlace(map: RoomMap, sit: Sit): boolean {
	const piece = map.pieces.find((p) => p.id === sit.piece);
	return (
		piece !== undefined && Number.isInteger(sit.place) && sit.place >= 0 && sit.place < piece.places
	);
}

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isKind = (k: unknown): k is PieceKind => PIECE_KINDS.includes(k as PieceKind);

function parsePiece(value: unknown): Piece | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const raw = value as Record<string, unknown>;
	const at = raw.at as Record<string, unknown> | null | undefined;
	if (
		typeof raw.id !== 'string' ||
		!raw.id ||
		!isKind(raw.kind) ||
		!at ||
		!isNumber(at.x) ||
		!isNumber(at.y)
	)
		return undefined;
	const kind = raw.kind;
	const places =
		kind === 'couch' && isNumber(raw.places)
			? clamp(Math.round(raw.places), MIN_COUCH, MAX_PLACES)
			: placesOf(kind);
	const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_NAME) : '';
	return {
		id: raw.id,
		kind,
		at: inside({ x: at.x, y: at.y }),
		turn: turnOf(isNumber(raw.turn) ? raw.turn : 0),
		places,
		...(name ? { name } : {})
	};
}

/** Reads a saved map, keeping the pieces that are valid and dropping the rest. */
export function parseRoomMap(value: unknown): RoomMap {
	const raw = (value as { pieces?: unknown } | null)?.pieces;
	if (!Array.isArray(raw)) return EMPTY_ROOM_MAP;
	const pieces: Piece[] = [];
	for (const item of raw) {
		const piece = parsePiece(item);
		if (piece && !pieces.some((p) => p.id === piece.id)) pieces.push(piece);
	}
	return pieces.length ? { pieces } : EMPTY_ROOM_MAP;
}

/** Reads a saved place to sit, or nothing. */
export function parseSit(value: unknown): Sit | undefined {
	const raw = value as Record<string, unknown> | null;
	return raw && typeof raw.piece === 'string' && isNumber(raw.place)
		? { piece: raw.piece, place: raw.place }
		: undefined;
}
