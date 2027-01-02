/**
 * The pictures of a table in a file (table-file.ts) on their way to a room and back. A file names
 * each by its link, and the room by the SHA-256 of its bytes once a copy is there. The room's
 * picture check can't make out the cards of a large sheet, so the parts of one that cards use are
 * copied instead (`MAX_SQUARES`).
 */
import type { FilePiece, FileSize } from './loaded.ts';
import { NO_PICTURE_COLOUR } from './piece-colours.ts';
import {
	facesOf,
	faceUp,
	MAX_SQUARES,
	MAX_TABLE_SIZE,
	type BagItem,
	type FacePicture,
	type Piece,
	type PieceFace,
	type Size
} from './pieces.ts';

/** A picture once it is in the room. */
export interface RoomPicture {
	/** The SHA-256 of its bytes. */
	file: string;
	/** Its width over its height. */
	ratio: number;
}

/** Nothing is smaller than can be seen. */
export const LEAST_SIZE = 2;

/**
 * A size from a file on a table: what it leaves to the picture as `ratio`, its width over its
 * height, makes it. While that isn't known, one with no height takes the shape `otherwise`.
 */
export const sizeIn = (
	{ width, height, widens }: FileSize,
	ratio: number | undefined,
	otherwise = 1
): Size => ({
	width:
		widens && ratio ? Math.min(Math.max(widens * ratio, LEAST_SIZE), MAX_TABLE_SIZE.width) : width,
	height: Math.max(
		Math.min(height ?? width / (ratio ?? otherwise), MAX_TABLE_SIZE.height),
		LEAST_SIZE
	)
});

const allFaces = (pieces: readonly FilePiece[]): PieceFace[] =>
	pieces.flatMap((piece) => [piece, ...(piece.inside ?? [])].flatMap(facesOf));

/** A picture to copy to the room: a whole one, or the part of a large sheet some cards are on. */
export interface PictureCopy {
	/** The link and the part, so the same picture always has the same key. */
	key: string;
	link: string;
	/** Which squares of the sheet, counted from 0. */
	part?: SheetPart;
}

export interface SheetPart {
	/** The whole sheet's. */
	columns: number;
	rows: number;
	/** The first square of the part, and how many squares it is each way. */
	column: number;
	row: number;
	across: number;
	down: number;
}

/** How many squares a part of a large sheet is each way, at most: `MAX_SQUARES` together. */
const PART = { across: 3, down: 2 };

/** What is copied for this picture, and which square of that it is. */
function copyOf({ file: link, square }: FacePicture): {
	copy: PictureCopy;
	square?: FacePicture['square'];
} {
	if (!square || square.columns * square.rows <= MAX_SQUARES)
		return { copy: { key: link, link }, square };
	const { columns, rows, at } = square;
	const [x, y] = [at % columns, Math.floor(at / columns)];
	const [column, row] = [x - (x % PART.across), y - (y % PART.down)];
	const across = Math.min(PART.across, columns - column);
	const down = Math.min(PART.down, rows - row);
	return {
		copy: {
			key: `${link} ${columns}x${rows} ${column},${row}`,
			link,
			part: { columns, rows, column, row, across, down }
		},
		...(across * down > 1
			? { square: { columns: across, rows: down, at: (y - row) * across + x - column } }
			: {})
	};
}

/**
 * Everything to copy, each once, in the order to do without them last: what is in view on the
 * table, the widest first, as a board's picture is the game; then what is on the most pieces.
 */
export function pictureCopies(pieces: readonly FilePiece[]): PictureCopy[] {
	const uses = new Map<string, { copy: PictureCopy; count: number }>();
	const inView = new Map<string, number>();
	for (const piece of pieces) {
		const { picture } = faceUp(piece);
		if (!picture) continue;
		const { key } = copyOf(picture).copy;
		inView.set(key, Math.max(inView.get(key) ?? 0, piece.size?.width ?? 1));
	}
	const widest = ({ copy }: { copy: PictureCopy }) => inView.get(copy.key) ?? 0;
	for (const { picture } of allFaces(pieces)) {
		if (!picture) continue;
		const { copy } = copyOf(picture);
		const use = uses.get(copy.key);
		if (use) use.count++;
		else uses.set(copy.key, { copy, count: 1 });
	}
	return [...uses.values()]
		.sort((a, b) => widest(b) - widest(a) || b.count - a.count)
		.map(({ copy }) => copy);
}

/** Puts the room's own pictures on a piece or what is in a bag, and gives it its height. */
function finisher(pictures: ReadonlyMap<string, RoomPicture>) {
	const face = ({ picture, ...rest }: PieceFace): PieceFace => {
		if (!picture) return rest;
		const { copy, square } = copyOf(picture);
		const there = pictures.get(copy.key);
		// Without its picture its words show, on the colour a piece with none has.
		if (!there) return { colour: NO_PICTURE_COLOUR, ...rest };
		const over = picture.over ? { over: picture.over } : {};
		return { ...rest, picture: { file: there.file, ...(square ? { square } : {}), ...over } };
	};
	/** A die's own colour shows where a side's picture isn't there. */
	const dieFace = ({ colour: _colour, ...side }: PieceFace): PieceFace => {
		const { colour: _plain, ...made } = face(side);
		void [_colour, _plain];
		return made;
	};
	const ratios = new Map<string, number>();
	/**
	 * What a side's picture, or its own square of a sheet, is wide for its height. All cards of one
	 * sheet share it, whichever part each is on, so a card's size never says which one lies face down.
	 */
	const ratioOf = ({ picture }: PieceFace): number | undefined => {
		if (!picture) return undefined;
		const { file, square: whole } = picture;
		const sheet = `${file} ${whole?.columns}x${whole?.rows}`;
		const known = ratios.get(sheet);
		if (known) return known;
		const { copy, square } = copyOf(picture);
		const there = pictures.get(copy.key)?.ratio;
		if (!there) return undefined;
		const ratio = square ? (there * square.rows) / square.columns : there;
		ratios.set(sheet, ratio);
		return ratio;
	};
	return <T extends Pick<Piece, 'pile' | 'die'> & { size?: FileSize }>(item: T) => {
		const { size, pile, die, ...rest } = item;
		return {
			...rest,
			...(size ? { size: sizeIn(size, ratioOf(pile[0].front)) } : {}),
			...(die ? { die: die.faces ? { ...die, faces: die.faces.map(dieFace) } : die } : {}),
			pile: pile.map((sides) => ({ ...sides, front: face(sides.front), back: face(sides.back) }))
		};
	};
}

type Item = Pick<Piece, 'pile' | 'die'> & { size?: FileSize; inside?: FilePiece['inside'] };
type InRoom<T extends Item> = Omit<T, 'size' | 'inside'> & Pick<Piece, 'size' | 'inside'>;

const finished = <T extends Item>(piece: T, finish: ReturnType<typeof finisher>): InRoom<T> => ({
	...(finish(piece) as unknown as InRoom<T>),
	...(piece.inside ? { inside: piece.inside.map((item) => finish(item) as BagItem) } : {})
});

/**
 * A piece with its pictures in the room, by `PictureCopy.key`; a side whose picture isn't there is
 * a plain one.
 */
export const inRoom = <T extends Item>(
	piece: T,
	pictures: ReadonlyMap<string, RoomPicture>
): InRoom<T> => finished(piece, finisher(pictures));

/** A file's pieces as the room has them (`inRoom`). */
export function withPictures(
	pieces: readonly FilePiece[],
	pictures: ReadonlyMap<string, RoomPicture>
): Piece[] {
	const finish = finisher(pictures);
	return pieces.map((piece, at) => ({ ...finished(piece, finish), id: `p${at}`, z: at + 1 }));
}

/** The picture in the file that this one in the room was copied from. */
function pictureHome(
	{ square, over }: FacePicture,
	{ link, part }: Pick<PictureCopy, 'link' | 'part'>
): FacePicture {
	const turned = over ? { over } : {};
	if (!part) return { file: link, ...(square ? { square } : {}), ...turned };
	const { columns, rows, column, row, across } = part;
	const at = square?.at ?? 0;
	const whole = (row + Math.floor(at / across)) * columns + column + (at % across);
	return { file: link, square: { columns, rows, at: whole }, ...turned };
}

/**
 * The room's pieces as a file has them, with the link each picture was copied from, by its name
 * in the room. Says how many pictures have no link, which are left out.
 */
export function withLinks(
	pieces: readonly Piece[],
	links: Readonly<Record<string, Pick<PictureCopy, 'link' | 'part'>>>
): { pieces: FilePiece[]; missing: number } {
	const missing = new Set<string>();
	const face = ({ picture, ...rest }: PieceFace): PieceFace => {
		if (!picture) return rest;
		const from = Object.hasOwn(links, picture.file) ? links[picture.file] : undefined;
		if (from) return { ...rest, picture: pictureHome(picture, from) };
		missing.add(picture.file);
		return rest;
	};
	const filed = <T extends Pick<Piece, 'pile' | 'die'>>(item: T): T => ({
		...item,
		...(item.die?.faces ? { die: { ...item.die, faces: item.die.faces.map(face) } } : {}),
		pile: item.pile.map((sides) => ({
			...sides,
			front: face(sides.front),
			back: face(sides.back)
		}))
	});
	const order = pieces.toSorted((a, b) => a.z - b.z);
	return {
		pieces: order.map(({ id: _id, z: _z, rev: _rev, holder: _holder, ...piece }) => {
			void [_id, _z, _rev, _holder];
			return { ...filed(piece), ...(piece.inside ? { inside: piece.inside.map(filed) } : {}) };
		}),
		missing: missing.size
	};
}
