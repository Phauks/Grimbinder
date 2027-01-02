/**
 * Pictures that come, or go, while their pieces are on the table. An imported table is put out at
 * once (Trevor, 2027-01-02, picked "C: Table at once"): a side waits for its picture as a plain one
 * with its words (`PieceFace.waits`), under a name that stands in for the picture's own until the
 * room is told that one.
 */
import { NO_PICTURE_COLOUR } from './piece-colours.ts';
import { LEAST_SIDE, MAX_TABLE_SIZE, type PieceFace, type PieceSize, type Size } from './pieces.ts';

/** A picture as the room has it. */
export interface RoomPicture {
	/** The SHA-256 its file there is called by. */
	file: string;
	/** Its width by its height. */
	ratio: number;
}

/** The pictures that came, by the name their sides wait under; none for one that never will. */
export type LatePictures = ReadonlyMap<string, RoomPicture | undefined>;

/** What the device that runs the room tells it. */
export interface PicturesCame {
	pictures: LatePictures;
	/** Nothing more comes: these are all of them, those it was told of before too. */
	last: boolean;
}

const MAX_CAME = 2_000;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
/** The SHA-256 a picture is called by in the room. */
export const isPictureFile = (value: unknown): value is string =>
	typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

/** What came, from this JSON; none when it isn't that. */
export function readPicturesCame(json: unknown): PicturesCame | undefined {
	if (!isObject(json) || !isObject(json.pictures)) return undefined;
	const pictures = new Map<string, RoomPicture | undefined>();
	for (const [name, came] of Object.entries(json.pictures).slice(0, MAX_CAME)) {
		if (!isPictureFile(name)) continue;
		const { file, ratio } = isObject(came) ? came : {};
		const there = isPictureFile(file) && typeof ratio === 'number' && ratio > 0;
		pictures.set(name, there ? { file, ratio } : undefined);
	}
	return { pictures, last: json.last === true };
}

/** How big a piece is that is this wide and has the shape of its picture. */
export const sizeByPicture = (width: number, ratio: number): Size => ({
	width,
	height: Math.max(Math.min(width / ratio, MAX_TABLE_SIZE.height), LEAST_SIDE)
});

interface Paint {
	/** The side as it is now; the same one when nothing about it changed. */
	face: (face: PieceFace, onDie: boolean) => PieceFace;
	size?: (size: PieceSize) => PieceSize;
}

/** Each side in it, and each size, painted; none when that changed nothing. */
function painted<T extends object>(from: T, { face, size }: Paint): T | undefined {
	let changed = false;
	const paint = (value: unknown, key: string, onDie: boolean): unknown => {
		if (Array.isArray(value)) return value.map((one) => paint(one, key, onDie));
		if (!isObject(value)) return value;
		const now =
			value.picture || value.waits
				? key === 'size'
					? size?.(value as unknown as PieceSize)
					: face(value, onDie)
				: undefined;
		if (now && now !== value) {
			changed = true;
			return now;
		}
		return Object.fromEntries(
			Object.entries(value).map(([name, one]) => [name, paint(one, name, onDie || name === 'die')])
		);
	};
	const made = paint(from, '', false) as T;
	return changed ? made : undefined;
}

/**
 * A piece, a line of the log or a card in the list of them, without this picture: a side that
 * showed it is a plain one with its words. None when it isn't on it.
 */
export const withoutPicture = <T extends object>(from: T, file: string): T | undefined =>
	painted(from, {
		face: (face, onDie) => {
			if (face.picture?.file !== file) return face;
			const { picture: _gone, ...rest } = face;
			void _gone;
			// A die's own colour shows on a side with none.
			return onDie ? rest : { colour: NO_PICTURE_COLOUR, ...rest };
		}
	});

/** The same, with the pictures that came on the sides that waited for them; none when none did. */
export const withPicturesCame = <T extends object>(
	from: T,
	pictures: LatePictures
): T | undefined =>
	painted(from, {
		face: (face) => {
			const { waits, colour, ...rest } = face;
			if (!waits || !pictures.has(waits.file)) return face;
			const plain = colour === undefined ? {} : { colour };
			const came = pictures.get(waits.file);
			if (!came) return { ...plain, ...rest };
			return {
				...(colour === NO_PICTURE_COLOUR ? {} : plain),
				...rest,
				picture: { ...waits, file: came.file }
			};
		},
		size: (size) => {
			const { waits, width, height } = size;
			if (!waits || !pictures.has(waits)) return size;
			const came = pictures.get(waits);
			return came ? sizeByPicture(width, came.ratio) : { width, height };
		}
	});
