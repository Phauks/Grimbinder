/**
 * Lays a Tabletop Simulator table out as pieces of the open table (core/open-table), where its
 * maker put them: its cards, decks, tokens, boards and bags with their pictures, and a labelled
 * piece for each 3D one. Its zones, scenery and scripts stay behind.
 *
 * Its places are in its own units, from the middle, with the far side of the table up the z axis,
 * and a turn of 180 degrees faces the near side
 * (https://api.tabletopsimulator.com/object/#getposition). A table whose players sit at the far side
 * is shown from there (`seenFromFar`). How big a piece is there isn't written down anywhere, so the
 * sizes here are worked out from how far apart makers put their pieces.
 */
import type { TableBook } from '../open-table/books.ts';
import { NO_PICTURE_COLOUR } from '../open-table/piece-colours.ts';
import {
	facesIn,
	facesOf,
	faceUp,
	MAX_ABOUT,
	MAX_FACES,
	MAX_NAME_WORDS,
	MAX_PIECE_LENGTH,
	MAX_PIECES,
	MAX_PILE,
	MAX_SIDES,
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
import { playingCard } from '../open-table/playing-cards.ts';
import { liveOf } from './dice.ts';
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
import type { Seating } from '../open-table/places.ts';
import {
	CARDS,
	DECKS,
	isObject,
	MAX_DEPTH,
	objects,
	pictureLink,
	text,
	whole,
	type Json
} from './save-json.ts';

/**
 * A size that is its picture's own shape once that is known: as high as the picture makes it, or
 * with `widens`, how wide a square picture is, as wide as it makes it. Without one it's `width`.
 */
type LaidSize = { width: number; height?: number; widens?: number };
type Laid<T extends { size?: Size }> = Omit<T, 'size'> & { size?: LaidSize };

/** The table before its pictures are in the room: each face's picture is still its link. */
export interface TableLayout {
	name: string;
	size: Size;
	pieces: (Omit<Laid<Piece>, 'inside'> & { inside?: Laid<BagItem>[] })[];
	/** Its rulebooks (rulebooks.ts). */
	books?: Omit<TableBook, 'id'>[];
	/** Pieces the open table has no place for, such as scenery, but for those with lost cards. */
	leftOut: number;
	/** Cards that are missing, as there are more than a table holds. */
	lostCards: number;
	/** Where the middle of its own table is on ours. */
	origin: { x: number; y: number };
	/** Its far side is at the bottom of ours (`seenFromFar`). */
	far: boolean;
	/** A place by each colour's hand, when the file has any. */
	seating?: Seating;
}

/** A picture once it is in the room. */
export interface RoomPicture {
	/** The SHA-256 of its bytes. */
	file: string;
	/** Its width over its height. */
	ratio: number;
}

/**
 * Our units to one of its. A card is 2.2 by 3.1 of them, so it comes out the size of ours; one
 * with a picture is as high, and as wide as its picture makes it. In real games wide cards lie
 * 4.7 apart and narrow ones 1.1, which is their pictures' width.
 */
export const UNIT = 4.5;
const CARD = { width: 2.2, height: 3.1 };
const FLAT_WIDTH = 1.8;
/** At this, the printed tracks and places of real games' tiles lie under the pieces on them. */
const TILE_WIDTH = 2;
/** How high a board is; its width is its picture's for that, which `WidthScale` says too. */
const BOARD_HEIGHT = 20;
/** A flat piece this wide lies under the others, as a board does. */
const BOARD_FROM = 9;
/** Nothing is smaller than can be seen, or wider than the table. */
const LEAST = 2;
/** What has a number to read on it is at least this high. */
const LEAST_READ = 3;

const FLAT = new Set([
	'Custom_Token',
	'Custom_Tile',
	'Custom_Token_Stack',
	'Custom_Tile_Stack',
	'Figurine_Custom'
]);
/** Six-sided and round. */
const ROUND_TILES = new Set<unknown>([1, 2]);
const BAGS = new Set([
	'Bag',
	'Infinite_Bag',
	'Custom_Model_Bag',
	'Custom_Model_Infinite_Bag',
	'Custom_Assetbundle_Bag',
	'Custom_Assetbundle_Infinite_Bag'
]);
/** What one of these is in its units at a scale of 1, going by how near makers put them. */
const LIVE_SIZE = {
	die: { width: 0.8, height: 0.8 },
	counter: { width: 2.6, height: 1.3 },
	clock: { width: 3.2, height: 1.5 }
} as const;
/** Zones, text and scenery: nothing anyone picks up. */
const NOT_PIECES = /Trigger$|^3DText$|^Custom_PDF$|^Tablet$|Table|^Notecard$/;
/** A 3D piece only its own engine can read is scenery when it's fixed in place. */
const isScenery = ({ Name, Locked }: Json) =>
	NOT_PIECES.test(String(Name ?? '')) || (Name === 'Custom_Assetbundle' && Locked === true);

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
	const scale = Math.max(wide, LEAST_READ / height);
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

/** The playing cards every table has, by the number each goes by there (`CardID`). */
const PLAYING_CARDS = (
	'K♣ Q♣ J♣ A♣ 10♣ K♦ Q♦ J♦ A♦ 10♦ 9♣ 8♣ 7♣ 6♣ 5♣ 9♦ 8♦ 7♦ 6♦ 5♦ 4♣ 3♣ 2♣ 3♦ 2♦ 4♦ ' +
	'5♠ 4♠ 3♠ 2♠ K♥ Q♥ J♥ A♥ 10♥ K♠ Q♠ J♠ A♠ 10♠ 9♥ 8♥ 7♥ 6♥ 5♥ 9♠ 8♠ 7♠ 6♠ 4♥ 3♥ 2♥'
).split(' ');

/** What its maker wrote about it, a line each. */
const aboutOf = (value: unknown): { about?: string } => {
	const about = text(value).slice(0, MAX_ABOUT).trim();
	return about ? { about } : {};
};

/** One card's two sides, from the sheets it or its deck names. */
function cardSides(card: Json, sheets: Json, deckName: unknown): PieceSides {
	const id = number(card.CardID, -1);
	const at = id >= 0 ? id % 100 : 0;
	const own = isObject(card.CustomDeck) ? card.CustomDeck : {};
	const key = Math.floor(id / 100);
	const found = own[key] ?? sheets[key];
	if (!isObject(found) && PLAYING_CARDS[id])
		return { ...guidOf(card), ...playingCard(PLAYING_CARDS[id]) };
	const sheet = isObject(found) ? found : {};
	const columns = whole(sheet.NumWidth, 10);
	const rows = whole(sheet.NumHeight, 7);
	const front = at < columns * rows ? pictureLink(sheet.FaceURL) : undefined;
	const back = pictureLink(sheet.BackURL);
	const square = columns * rows > 1 ? { square: { columns, rows, at } } : {};
	return {
		...guidOf(card),
		front: {
			...named(card.Nickname),
			...aboutOf(card.Description),
			// One with no picture is a card all the same, which a deck would be short of.
			...(front ? { picture: { file: front, ...square } } : { colour: NO_PICTURE_COLOUR })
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

/**
 * How long one piece may be as JSON here. The room takes longer ones (`MAX_PIECE_LENGTH`), as a
 * picture's name there can be longer than the link it has now.
 */
const MAX_LENGTH = MAX_PIECE_LENGTH * 0.75;

/** These in as few groups as one pile or bag each can hold, in order. */
function groups<T>(items: readonly T[], faces: (item: T) => number): T[][] {
	const full: T[][] = [[]];
	let [held, length] = [2, 0];
	for (const item of items) {
		const more = { faces: faces(item), length: JSON.stringify(item).length };
		const group = full.at(-1)!;
		const fits =
			group.length < MAX_PILE &&
			held + more.faces <= MAX_FACES &&
			length + more.length <= MAX_LENGTH;
		if (fits || !group.length) group.push(item);
		else {
			full.push([item]);
			[held, length] = [2, 0];
		}
		held += more.faces;
		length += more.length;
	}
	return full;
}

/**
 * The same as piles and bags no fuller than one may be: the first has its name for the scripts,
 * and of a pile it is the top.
 */
function split(item: Item): Item[] {
	const { guid, ...rest } = item;
	const named = (each: Item, i: number): Item =>
		i || guid === undefined ? each : { ...each, guid };
	if ('inside' in rest)
		return groups(
			rest.inside.flatMap((each) => split(each) as Laid<BagItem>[]),
			facesIn
		).map((inside, i) => named({ ...rest, inside }, i));
	// From the bottom up, so the full ones are cut off the top.
	const piles = groups(item.pile.toReversed(), () => 2);
	if (piles.length === 1) return [item];
	return piles.map((pile, i) => named({ ...rest, pile: pile.reverse() }, i));
}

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
			.slice(0, MAX_SIDES)
			.map((card) => cardSides(card, sheets, DECKS.has(kind) && piece.Nickname));
		if (!pile.length) return undefined;
		// Its first card is the one on top while the deck lies face down.
		if (over) pile.reverse();
		const { size } = sized(CARD.width * wide, CARD.height * deep);
		return {
			shape: 'card',
			...own,
			...down,
			size: { ...size, widens: CARD.height * wide * UNIT },
			pile
		};
	}

	if (BAGS.has(kind)) {
		const inside =
			depth > MAX_DEPTH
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
			// How big one of its maker's own shape is, its scale alone doesn't say.
			...(kind.startsWith('Custom') ? sized(2.6, 2.6) : sized(2.6 * wide, 2.6 * deep)),
			pile: [{ front: face, back: face }],
			...(kind.includes('Infinite') ? { endless: true as const } : {}),
			inside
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
		const tile = isObject(image.CustomTile) ? image.CustomTile : undefined;
		if (kind === 'Custom_Board') {
			const widens = BOARD_HEIGHT * wide;
			const { size } = sized(widens * (number(image.WidthScale) || 1), BOARD_HEIGHT * deep);
			return {
				shape: 'board',
				...own,
				...down,
				size: { ...size, widens: widens * UNIT },
				pile: [{ front, back }]
			};
		}
		const width = (tile ? TILE_WIDTH : FLAT_WIDTH) * wide;
		// A tile that stretches is as wide as its picture makes it: in real games their pictures are
		// of every shape, and nearly all have the same scale both ways. Round and six-sided ones,
		// and those that don't stretch, keep their own shape. Any other piece is as high.
		const size: { size: LaidSize } = tile ? sized(width, TILE_WIDTH * deep) : sized(width);
		if (tile && tile.Stretch !== false && !ROUND_TILES.has(tile.Type))
			size.size.widens = width * UNIT;
		if (width >= BOARD_FROM)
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

	if (!kind || isScenery(piece)) return undefined;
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
	['card', 'bag', 'die', 'counter', 'clock'].includes(shape) || !!pile[0].front.picture;

const within = (item: Item): (Item | Laid<BagItem>)[] => [
	item,
	...('inside' in item ? item.inside : [])
];
const cardsIn = (item: Item): number =>
	within(item).reduce((sum, { shape, pile }) => sum + (shape === 'card' ? pile.length : 0), 0);
const sidesIn = (item: Item): number =>
	within(item).reduce((sum, { pile }) => sum + pile.length, 0);

/** The table in this JSON, laid out; its pictures are still links (`withPictures`). */
export function layTable(json: Json, name: string): TableLayout {
	const half = { x: MAX_TABLE_SIZE.width / 2 / UNIT, z: MAX_TABLE_SIZE.height / 2 / UNIT };
	const all = objects(json.ObjectStates);
	const far = seenFromFar(json);
	const found = all.flatMap((piece) => {
		const at = isObject(piece.Transform) ? piece.Transform : {};
		const [x, z] = [number(at.posX), number(at.posZ)].map((value) => (far ? -value : value));
		const item = itemOf(piece);
		// A plain piece that can't be picked up is part of the furniture.
		if (!item || (piece.Locked === true && !wanted(item))) return [];
		const lies = {
			piece,
			z,
			height: number(at.posY),
			heading: headingOf({ x: number(at.rotX), y: number(at.rotY, 180) })
		};
		// What one pile or bag can't hold lies in more of them, side by side.
		return split(item).map((each, i) => ({
			...lies,
			item: each,
			x: x + (i * 1.1 * (each.size?.width ?? 0)) / UNIT
		}));
	});
	// Cards first: a game short of a card can't be played, and one short of a cube can.
	const worth = ({ item }: { item: Item }) => (cardsIn(item) ? 2 : Number(wanted(item)));
	let sides = 0;
	const kept: typeof found = [];
	const short = new Set<Json>();
	let lostCards = 0;
	for (const each of found.toSorted((a, b) => worth(b) - worth(a))) {
		const more = sidesIn(each.item);
		if (kept.length < MAX_PIECES && sides + more <= MAX_SIDES) {
			kept.push(each);
			sides += more;
			continue;
		}
		const cards = cardsIn(each.item);
		lostCards += cards;
		if (cards) short.add(each.piece);
	}

	const span = (values: number[]) => ({
		low: Math.min(...values, 0),
		high: Math.max(...values, 0)
	});
	/** What lies further out than any table reaches is brought in to its edge. */
	const near = (value: number, most: number) => Math.min(Math.max(value, -most), most);
	const [across, along] = [
		span(kept.map(({ x }) => near(x, half.x))),
		span(kept.map(({ z }) => near(z, half.z)))
	];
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
	const told = new Set([...kept.map(({ piece }) => piece), ...short]);
	const leftOut = all.filter((piece) => !told.has(piece) && !isScenery(piece)).length;
	const side = far ? -1 : 1;
	const places = seatsIn(handsOf(json)).map(({ at }) => ({
		x: place(origin.x + side * at.x * UNIT, size.width),
		y: place(origin.y - side * at.z * UNIT, size.height)
	}));
	return {
		name,
		size,
		pieces,
		leftOut,
		lostCards,
		origin,
		far,
		...(places.length ? { seating: { middle: origin, places } } : {})
	};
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

/**
 * Everything to copy, each once, in the order to do without them last: what is in view on the
 * table, the widest first, as a board's picture is the game; then what is on the most pieces.
 */
export function pictureCopies(layout: TableLayout): PictureCopy[] {
	const uses = new Map<string, { copy: PictureCopy; count: number }>();
	const inView = new Map<string, number>();
	for (const piece of layout.pieces) {
		const { picture } = faceUp(piece);
		if (!picture) continue;
		const { key } = copyOf(picture).copy;
		inView.set(key, Math.max(inView.get(key) ?? 0, piece.size?.width ?? 1));
	}
	const widest = ({ copy }: { copy: PictureCopy }) => inView.get(copy.key) ?? 0;
	for (const { picture } of allFaces(layout)) {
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

/**
 * The pieces with their pictures in the room, by `PictureCopy.key`; a side whose picture isn't
 * there is a plain one.
 */
export function withPictures(
	{ pieces }: TableLayout,
	pictures: ReadonlyMap<string, RoomPicture>
): Piece[] {
	const finish = finisher(pictures);
	return pieces.map((piece) => ({
		...(finish(piece) as unknown as Piece),
		...(piece.inside ? { inside: piece.inside.map((item) => finish(item) as BagItem) } : {})
	}));
}

/** One object of a file as a piece without its place, with what of its pictures is in the room. */
export function savedItem(
	save: Json,
	pictures: ReadonlyMap<string, RoomPicture>
): Omit<Piece, 'id' | 'x' | 'y' | 'z' | 'turn'> | undefined {
	const item = itemOf(save);
	if (!item) return undefined;
	const finish = finisher(pictures);
	const inside = 'inside' in item ? item.inside : undefined;
	return {
		...(finish(item) as Omit<Piece, 'id' | 'x' | 'y' | 'z' | 'turn'>),
		...(inside ? { inside: inside.map((one) => finish(one) as BagItem) } : {}),
		...(save.Locked === true ? { locked: true as const } : {})
	};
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
	return <T extends Pick<Piece, 'pile' | 'die'> & { size?: LaidSize }>(item: T) => {
		const { size, pile, die, ...rest } = item;
		const ratio = ratioOf(pile[0].front);
		const height =
			size && Math.min(size.height ?? size.width / (ratio ?? 1), MAX_TABLE_SIZE.height);
		return {
			...rest,
			...(size
				? {
						size: {
							width:
								size.widens && ratio
									? Math.min(Math.max(size.widens * ratio, LEAST), MAX_TABLE_SIZE.width)
									: size.width,
							height: Math.max(height!, LEAST)
						}
					}
				: {}),
			...(die ? { die: die.faces ? { ...die, faces: die.faces.map(dieFace) } : die } : {}),
			pile: pile.map((sides) => ({ ...sides, front: face(sides.front), back: face(sides.back) }))
		};
	};
}
