/**
 * Lays a Tabletop Simulator table out as pieces of the open table (core/open-table), where its
 * maker put them: its cards, decks, tokens, boards and bags with their pictures, and a labelled
 * piece for each 3D one. Its hidden zones are hidden areas; its other zones, scenery and scripts
 * stay behind.
 *
 * Its places are in its own units, from the middle, with the far side of the table up the z axis,
 * and a turn of 180 degrees faces the near side
 * (https://api.tabletopsimulator.com/object/#getposition). A table whose players sit at the far side
 * is shown from there (`seenFromFar`). How big a piece is there isn't written down anywhere, so the
 * sizes here are worked out from how far apart makers put their pieces.
 */
import { NO_PICTURE_COLOUR } from '../open-table/piece-colours.ts';
import {
	facesOf,
	MAX_ABOUT,
	MAX_NAME_WORDS,
	MAX_PIECES,
	MAX_PILE,
	MAX_SQUARES,
	MAX_TABLE_SIZE,
	TABLE_SIZE,
	turnsRound,
	type BagItem,
	type FacePicture,
	type Piece,
	type PieceFace,
	type PieceSides,
	type Size
} from '../open-table/pieces.ts';
import { liveOf } from './dice.ts';
import { hiddenZones } from './hidden-zones.ts';
import {
	handsOf,
	headingOf,
	liesDown,
	placeIn,
	quarterOf,
	seatsIn,
	seenFromFar,
	transformOf
} from './lying.ts';
import type { HiddenArea } from '../open-table/hidden-areas.ts';
import type { Known } from '../open-table/known.ts';
import type { Seating } from '../open-table/places.ts';
import {
	CARDS,
	DECKS,
	isObject,
	objects,
	pictureLink,
	text,
	whole,
	type Json
} from './save-json.ts';

/** A size whose height is its picture's own, once that is known. */
type LaidSize = { width: number; height?: number };
type Laid<T extends { size?: Size }> = Omit<T, 'size'> & { size?: LaidSize };

/** The table before its pictures are in the room: each face's picture is still its link. */
export interface TableLayout {
	name: string;
	size: Size;
	pieces: (Omit<Laid<Piece>, 'inside'> & { inside?: Laid<BagItem>[] })[];
	/** Pieces the open table has no place for. */
	leftOut: number;
	/** Where the middle of its own table is on ours. */
	origin: { x: number; y: number };
	/** Its far side is at the bottom of ours (`seenFromFar`). */
	far: boolean;
	/** A place by each colour's hand, when the file has any. */
	seating?: Seating;
	/** Its hidden zones; the room gives each an id. */
	hidden?: Omit<HiddenArea, 'id'>[];
	/** What everyone is told of each hand, when it isn't what our tables start with. */
	handsKnown?: Known;
}

/** A picture once it is in the room. */
export interface RoomPicture {
	/** The SHA-256 of its bytes. */
	file: string;
	/** Its width over its height. */
	ratio: number;
}

/** Our units to one of its. A card is 2.2 by 3.1 of them, so it comes out the size of ours. */
export const UNIT = 4.5;
const CARD = { width: 2.2, height: 3.1 };
const FLAT_WIDTH = 1.8;
const BOARD_WIDTH = 20;
/** A flat piece this wide lies under the others, as a board does. */
const BOARD_FROM = 9;
/** Nothing is smaller than can be seen, or wider than the table. */
const LEAST = 3;

const FLAT = new Set([
	'Custom_Token',
	'Custom_Tile',
	'Custom_Token_Stack',
	'Custom_Tile_Stack',
	'Figurine_Custom'
]);
const BAGS = new Set(['Bag', 'Custom_Model_Bag', 'Infinite_Bag', 'Custom_Model_Infinite_Bag']);
/** What one of these is in its units at a scale of 1, going by how near makers put them. */
const LIVE_SIZE = {
	die: { width: 0.8, height: 0.8 },
	counter: { width: 2.6, height: 1.3 },
	clock: { width: 3.2, height: 1.5 }
} as const;
/** Zones, text and scenery: nothing anyone picks up. */
const NOT_PIECES = /Trigger$|^3DText$|^Custom_Assetbundle|^Custom_PDF$|^Tablet$|Table|^Notecard$/;

const number = (value: unknown, otherwise = 0): number =>
	typeof value === 'number' && Number.isFinite(value) ? value : otherwise;

/** Its colour, which it gives as shares of red, green and blue. */
function colourOf(piece: Json): string {
	const tint = isObject(piece.ColorDiffuse) ? piece.ColorDiffuse : {};
	const part = (value: unknown) =>
		Math.round(Math.min(Math.max(number(value, 0.6), 0), 1) * 255)
			.toString(16)
			.padStart(2, '0');
	return `#${part(tint.r)}${part(tint.g)}${part(tint.b)}`;
}

/** A die, a counter or a clock as a piece without its place; none for anything else. */
export function liveItem(piece: Json): BagItem | undefined {
	const from = transformOf(piece);
	const live = liveOf(piece, placeIn(from, 'rot', 0));
	if (!live) return undefined;
	const wide = (Math.abs(number(from.scaleX, 1)) || 1) * UNIT;
	const { width, height } = LIVE_SIZE[live.shape];
	// Never too small to read, and as wide for its height as it is.
	const scale = Math.max(wide, LEAST / height);
	const size = {
		width: Math.min(width * scale, TABLE_SIZE.width),
		height: Math.min(height * scale, TABLE_SIZE.height)
	};
	const face: PieceFace = { ...named(piece.Nickname), colour: colourOf(piece) };
	return { ...live, size, pile: [{ front: face, back: face }] };
}

/** What its own scripts call it. */
const guidOf = (piece: Json): { guid?: string } =>
	typeof piece.GUID === 'string' && /^[\w-]{1,20}$/.test(piece.GUID) ? { guid: piece.GUID } : {};

const named = (value: unknown): { words?: string } => {
	const words = text(value).replace(/\s+/g, ' ').slice(0, MAX_NAME_WORDS).trim();
	return words ? { words } : {};
};

/** What its maker wrote about it, a line each. */
const aboutOf = (value: unknown): { about?: string } => {
	const about = text(value).slice(0, MAX_ABOUT).trim();
	return about ? { about } : {};
};

/** One card's two sides, from the sheets it or its deck names. */
function cardSides(card: Json, sheets: Json, deckName: unknown): PieceSides | undefined {
	const id = card.CardID;
	const at = typeof id === 'number' && id >= 0 ? id % 100 : 0;
	const own = isObject(card.CustomDeck) ? card.CustomDeck : {};
	const key = Math.floor(number(id, -100) / 100);
	const sheet = own[key] ?? sheets[key];
	if (!isObject(sheet)) return undefined;
	const columns = whole(sheet.NumWidth, 10);
	const rows = whole(sheet.NumHeight, 7);
	const front = pictureLink(sheet.FaceURL);
	const back = pictureLink(sheet.BackURL);
	if (!front || at >= columns * rows) return undefined;
	const square = columns * rows > 1 ? { square: { columns, rows, at } } : {};
	return {
		...guidOf(card),
		front: {
			...named(card.Nickname),
			...aboutOf(card.Description),
			picture: { file: front, ...square }
		},
		back: {
			...named(deckName),
			// Each card has a back of its own when its maker says so, on a sheet like the fronts'.
			...(back ? { picture: { file: back, ...(sheet.UniqueBack === true ? square : {}) } } : {})
		}
	};
}

/** A piece without its place, however deep in a bag it was. */
type Item =
	| Laid<BagItem>
	| {
			shape: 'bag';
			guid?: string;
			pile: PieceSides[];
			inside: Laid<BagItem>[];
			endless?: true;
			size: LaidSize;
	  };

function itemOf(piece: Json, depth = 0): Item | undefined {
	const kind = String(piece.Name ?? '');
	const from = isObject(piece.Transform) ? piece.Transform : {};
	const { scaleX, scaleZ } = from;
	const wide = Math.abs(number(scaleX, 1)) || 1;
	const deep = Math.abs(number(scaleZ, 1)) || 1;
	const over = liesDown(placeIn(from, 'rot', 0));
	const down = over ? { down: true as const } : {};
	const own = guidOf(piece);
	const sized = (width: number, height?: number): { size: LaidSize } => ({
		size: {
			width: Math.min(Math.max(width * UNIT, LEAST), MAX_TABLE_SIZE.width),
			...(height === undefined
				? {}
				: { height: Math.min(Math.max(height * UNIT, LEAST), MAX_TABLE_SIZE.height) })
		}
	});

	if (CARDS.has(kind) || DECKS.has(kind)) {
		const sheets = isObject(piece.CustomDeck) ? piece.CustomDeck : {};
		const inside = objects(piece.ContainedObjects);
		const ids = Array.isArray(piece.DeckIDs) ? piece.DeckIDs : [];
		// Older tables list only the numbers of a deck's cards.
		const cards = CARDS.has(kind)
			? [piece]
			: inside.length
				? inside
				: ids.map((CardID) => ({ CardID }));
		const pile = cards
			.slice(0, MAX_PILE)
			.flatMap((card) => cardSides(card, sheets, DECKS.has(kind) && piece.Nickname) ?? []);
		if (!pile.length) return undefined;
		// Its first card is the one on top while the deck lies face down.
		if (over) pile.reverse();
		return {
			shape: 'card',
			...own,
			...down,
			...sized(CARD.width * wide, CARD.height * deep),
			pile
		};
	}

	if (BAGS.has(kind)) {
		const inside =
			depth > 4
				? []
				: objects(piece.ContainedObjects).flatMap((each) => {
						const item = itemOf(each, depth + 1);
						// A bag in a bag is emptied into it.
						return !item
							? []
							: item.shape === 'bag'
								? 'inside' in item
									? item.inside
									: []
								: [item as Laid<BagItem>];
					});
		const face = { ...named(piece.Nickname), colour: colourOf(piece) };
		return {
			shape: 'bag',
			...own,
			...sized(2.6, 2.6),
			pile: [{ front: face, back: face }],
			...(kind.includes('Infinite') ? { endless: true as const } : {}),
			inside: inside.slice(0, MAX_PILE)
		};
	}

	const count = Math.min(Math.max(whole(piece.Number, 1), 1), MAX_PILE);
	if (FLAT.has(kind) || kind === 'Custom_Board') {
		const image = isObject(piece.CustomImage) ? piece.CustomImage : {};
		const file = pictureLink(image.ImageURL);
		if (!file) return undefined;
		const front: PieceFace = {
			...named(piece.Nickname),
			...aboutOf(piece.Description),
			picture: { file }
		};
		const other = pictureLink(image.ImageSecondaryURL);
		const back: PieceFace = other ? { picture: { file: other } } : front;
		const width = (kind === 'Custom_Board' ? BOARD_WIDTH : FLAT_WIDTH) * wide;
		const tile = isObject(image.CustomTile) ? image.CustomTile : undefined;
		// A tile's picture is stretched over it; every other piece is the shape of its picture.
		const size = tile && tile.Stretch !== false ? sized(width, FLAT_WIDTH * deep) : sized(width);
		if (kind === 'Custom_Board' || width >= BOARD_FROM)
			return { shape: 'board', ...own, ...down, ...size, pile: [{ front, back }] };
		return {
			shape: 'token',
			...own,
			// 2 is a round tile.
			...(tile?.Type === 2 ? {} : { square: true as const }),
			...down,
			...size,
			pile: Array.from({ length: count }, () => ({ front, back }))
		};
	}

	const live = liveItem(piece);
	if (live) return { ...live, ...own };

	if (!kind || NOT_PIECES.test(kind)) return undefined;
	const face: PieceFace = { ...named(piece.Nickname), colour: colourOf(piece) };
	return {
		shape: 'token',
		...own,
		...sized(FLAT_WIDTH * Math.min(wide, 3), FLAT_WIDTH * Math.min(wide, 3)),
		pile: Array.from({ length: count }, () => ({ front: face, back: face }))
	};
}

/**
 * Whether there is something to see or use on it, so it is kept before a plain one when there are
 * too many, and where a plain one is scenery.
 */
const wanted = ({ pile, shape }: Item) =>
	['bag', 'die', 'counter', 'clock'].includes(shape) || !!pile[0].front.picture;

/** The table in this JSON, laid out; its pictures are still links (`withPictures`). */
export function layTable(json: Json, name: string): TableLayout {
	const half = { x: MAX_TABLE_SIZE.width / 2 / UNIT, z: MAX_TABLE_SIZE.height / 2 / UNIT };
	const all = objects(json.ObjectStates);
	const far = seenFromFar(json);
	const found = all.flatMap((piece) => {
		const at = isObject(piece.Transform) ? piece.Transform : {};
		const [x, z] = [number(at.posX), number(at.posZ)].map((value) => (far ? -value : value));
		// Out past the edge is where makers keep what nobody needs to see.
		if (Math.abs(x) > half.x || Math.abs(z) > half.z) return [];
		const item = itemOf(piece);
		// A plain piece that can't be picked up is part of the furniture.
		if (!item || (piece.Locked === true && !wanted(item))) return [];
		return [
			{
				piece,
				item,
				x,
				z,
				height: number(at.posY),
				heading: headingOf({ x: number(at.rotX), y: number(at.rotY, 180) })
			}
		];
	});
	const kept = [
		...found.filter(({ item }) => wanted(item)),
		...found.filter(({ item }) => !wanted(item))
	].slice(0, MAX_PIECES);

	const span = (values: number[]) => ({
		low: Math.min(...values, 0),
		high: Math.max(...values, 0)
	});
	const side = far ? -1 : 1;
	const zones = hiddenZones(json).filter(
		({ at }) => Math.abs(at.x) <= half.x && Math.abs(at.z) <= half.z
	);
	// Something may be put in an empty one later, so there is room for it.
	const middles = [...kept, ...zones.map(({ at }) => ({ x: side * at.x, z: side * at.z }))];
	const [across, along] = [span(middles.map(({ x }) => x)), span(middles.map(({ z }) => z))];
	const EDGE = 12;
	const fit = ({ low, high }: { low: number; high: number }, least: number, most: number) =>
		Math.round(Math.min(Math.max((high - low) * UNIT + 2 * EDGE, least), most));
	const size = {
		width: fit(across, TABLE_SIZE.width, MAX_TABLE_SIZE.width),
		height: fit(along, TABLE_SIZE.height, MAX_TABLE_SIZE.height)
	};
	const round = (value: number) => Math.round(value * 10) / 10;
	const place = (value: number, most: number) => round(Math.min(Math.max(value, 0), most));
	const origin = {
		x: size.width / 2 - ((across.low + across.high) / 2) * UNIT,
		y: size.height / 2 + ((along.low + along.high) / 2) * UNIT
	};

	const pieces = kept
		// The lowest first, so what lies on something is drawn over it.
		.toSorted((a, b) => a.height - b.height)
		.map(({ piece, item, x, z, heading }, at) => ({
			...item,
			id: `m${at}`,
			x: place(origin.x + x * UNIT, size.width),
			y: place(origin.y - z * UNIT, size.height),
			z: at + 1,
			// What looks the same from every side stays the right way up, for what is written on it.
			turn: turnsRound(item.shape) ? quarterOf(heading, far) : 0,
			...(piece.Locked === true ? { locked: true as const } : {})
		}));
	const spot = (at: { x: number; z: number }) => ({
		x: place(origin.x + side * at.x * UNIT, size.width),
		y: place(origin.y - side * at.z * UNIT, size.height)
	});
	const places = seatsIn(handsOf(json)).map(({ at }) => spot(at));
	const hidden = zones.map(({ at, width, depth, angle, seers }) => ({
		...spot(at),
		width: round(width * UNIT),
		height: round(depth * UNIT),
		...(angle ? { angle } : {}),
		seers
	}));
	const pieceCount = all.filter((piece) => !NOT_PIECES.test(String(piece.Name ?? ''))).length;
	return {
		name,
		size,
		pieces,
		leftOut: Math.max(0, pieceCount - pieces.length),
		origin,
		far,
		...(places.length ? { seating: { middle: origin, places } } : {}),
		...(hidden.length ? { hidden } : {}),
		...(openHands(json) ? { handsKnown: 'all' } : {})
	};
}

/**
 * Whether everyone sees what is in a hand: 2 in a save is its Hiding option on Disable. On Reverse,
 * 1, everyone but its owner does; ours shows it to them too. Older saves spell it Hidding.
 */
function openHands({ Hands }: Json): boolean {
	const { Hiding, Hidding } = (Hands ?? {}) as Json;
	return [1, 2].includes((Hiding ?? Hidding) as number);
}

const allFaces = ({ pieces }: TableLayout): PieceFace[] =>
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

/** Everything to copy, each once, what is on the most pieces first. */
export function pictureCopies(layout: TableLayout): PictureCopy[] {
	const uses = new Map<string, { copy: PictureCopy; count: number }>();
	for (const { picture } of allFaces(layout)) {
		if (!picture) continue;
		const { copy } = copyOf(picture);
		const use = uses.get(copy.key);
		if (use) use.count++;
		else uses.set(copy.key, { copy, count: 1 });
	}
	return [...uses.values()].sort((a, b) => b.count - a.count).map(({ copy }) => copy);
}

/**
 * The pieces with their pictures in the room, by `PictureCopy.key`; a side whose picture isn't
 * there is a plain one.
 */
export function withPictures(
	{ pieces }: TableLayout,
	pictures: ReadonlyMap<string, RoomPicture>
): Piece[] {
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
	const finish = <T extends Pick<Piece, 'pile' | 'die'> & { size?: LaidSize }>(item: T) => {
		const { size, pile, die, ...rest } = item;
		// Only a piece with a whole picture takes its shape from it.
		const link = pile[0].front.picture?.file;
		const ratio = (link !== undefined && pictures.get(link)?.ratio) || 1;
		const height = size && Math.min(size.height ?? size.width / ratio, MAX_TABLE_SIZE.height);
		return {
			...rest,
			...(size ? { size: { width: size.width, height: Math.max(height!, LEAST) } } : {}),
			...(die ? { die: die.faces ? { ...die, faces: die.faces.map(dieFace) } : die } : {}),
			pile: pile.map((sides) => ({ ...sides, front: face(sides.front), back: face(sides.back) }))
		};
	};
	return pieces.map((piece) => ({
		...(finish(piece) as unknown as Piece),
		...(piece.inside ? { inside: piece.inside.map((item) => finish(item) as BagItem) } : {})
	}));
}
