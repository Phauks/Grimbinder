/**
 * The shapes the app has for a laurel's layers (plan M245), each in a box of 100 about its
 * middle, its top pointing out from the token. Plain shapes worked out here, no one's drawings.
 */
import { leafPaths } from './laurel.ts';
import { parsePath, type Path } from './path.ts';

/** One shape's parts, each painted in its own shade: the last ones over the first. */
export interface Piece {
	/** In the colour's dark, under the rest: the unlit side of a moon. */
	dim?: Path;
	/** Its whole outline, in the colour itself. */
	full?: Path;
	/** What the light falls on. */
	lit?: Path;
	/** Thin dark lines over it. */
	line?: Path;
}

type Point = readonly [number, number];

const n = (value: number) => String(Math.round(value * 100) / 100);
const polar = (r: number, degrees: number): Point => [
	r * Math.sin((degrees * Math.PI) / 180),
	-r * Math.cos((degrees * Math.PI) / 180)
];
const poly = (points: readonly Point[]) =>
	`M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
/** Clockwise, as the outlines it is joined to are, or where they overlap would be a hole. */
const disc = (r: number, [x, y]: Point = [0, 0]) =>
	`M${n(x - r)} ${n(y)}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const star = (points: number, out: number, within: number) =>
	poly(
		Array.from({ length: points * 2 }, (_, i) => polar(i % 2 ? within : out, (i * 180) / points))
	);

function piece(text: Partial<Record<keyof Piece, string>>): Piece {
	return Object.fromEntries(
		Object.entries(text).flatMap(([part, d]) => {
			const path = d && parsePath(d);
			return path ? [[part, path]] : [];
		})
	);
}

function leaf(kind: 'laurel' | 'round' | 'ivy' | 'feather', width: number): Piece {
	const { full, half, rib } = leafPaths(kind, [0, 50], [0, -1], 100, width);
	return piece({ full, lit: half, line: rib });
}

/** A moon so far through its month, from new (0) through full (a half) towards new again. */
function moon(through: number): Piece {
	const bulge = Math.cos(through * 2 * Math.PI);
	const waxing = through < 0.5;
	const inner = bulge > 0 === waxing ? 0 : 1;
	return piece({
		dim: disc(46),
		...(through === 0
			? {}
			: {
					lit: `M0 -46A46 46 0 0 ${waxing ? 1 : 0} 0 46A${n(Math.abs(bulge) * 46)} 46 0 0 ${inner} 0 -46Z`
				})
	});
}

const STAR_LIGHT = Array.from({ length: 5 }, (_, i) =>
	poly([[0, 0], polar(50, i * 72), polar(21, i * 72 + 36)])
).join('');

/** Every shape the app has, by id, with its name and how it is drawn. */
const SHAPES = {
	leaf: ['Leaf', () => leaf('laurel', 30)],
	round: ['Round leaf', () => leaf('round', 34)],
	ivy: ['Ivy leaf', () => leaf('ivy', 46)],
	feather: ['Feather', () => leaf('feather', 20)],
	petal: [
		'Petal',
		() =>
			piece({
				full: 'M0 50C-46 20 -40 -50 0 -50C40 -50 46 20 0 50Z',
				lit: 'M0 50C-46 20 -40 -50 0 -50Z',
				line: 'M0 44L0 -16'
			})
	],
	star: ['Star', () => piece({ full: star(5, 50, 21), lit: STAR_LIGHT })],
	badge: [
		'Badge',
		() =>
			piece({
				full:
					star(6, 43, 25) +
					Array.from({ length: 6 }, (_, i) => disc(7, polar(43, i * 60))).join(''),
				lit: disc(15),
				line: disc(19)
			})
	],
	moon: [
		'Crescent',
		() =>
			piece({
				full: 'M20 -46A50 50 0 1 0 20 46A60 60 0 0 1 20 -46Z',
				lit: 'M20 -46A50 50 0 0 0 -49 4L-2 4A60 60 0 0 1 20 -46Z'
			})
	],
	phases: ['Phases of the moon', moon],
	flame: [
		'Flame',
		() =>
			piece({
				full: 'M0 50C-44 50 -40 4 -14 -14C-16 -2 -8 2 -6 4C-10 -20 4 -36 2 -50C34 -24 44 50 0 50Z',
				lit: 'M0 46C-20 46 -18 22 -2 8C0 18 22 46 0 46Z'
			})
	],
	ray: ['Ray', () => piece({ full: 'M-18 50L0 -50L18 50Z', lit: 'M-18 50L0 -50L0 50Z' })],
	tooth: [
		'Cog tooth',
		() =>
			piece({
				full: 'M-50 50L-34 -40L34 -40L50 50Z',
				lit: 'M-50 50L-34 -40L-6 -40L-6 50Z'
			})
	],
	gem: [
		'Gem',
		() =>
			piece({
				full: 'M0 -50L38 0L0 50L-38 0Z',
				lit: 'M0 -50L0 0L-38 0Z',
				line: 'M-38 0L38 0M0 -50L0 50'
			})
	],
	berry: ['Berry', () => piece({ full: disc(48), lit: disc(13, [-14, -14]) })],
	heart: [
		'Heart',
		() =>
			piece({
				full: 'M0 48C-64 4 -52 -44 -24 -44C-10 -44 -2 -34 0 -26C2 -34 10 -44 24 -44C52 -44 64 4 0 48Z'
			})
	],
	spade: [
		'Spade',
		() =>
			piece({
				full: 'M0 -48C-10 -26 -46 -8 -44 16C-42 36 -16 38 -6 24C-8 36 -12 44 -18 48L18 48C12 44 8 36 6 24C16 38 42 36 44 16C46 -8 10 -26 0 -48Z'
			})
	],
	club: [
		'Club',
		() =>
			piece({
				full: `${disc(20, [0, -28])}${disc(20, [-26, 8])}${disc(20, [26, 8])}M-10 -14L10 -14L14 14L6 20L18 48L-18 48L-6 20L-14 14Z`
			})
	],
	crown: [
		'Crown',
		() =>
			piece({
				full: `M-44 40L-46 -20L-22 6L0 -34L22 6L46 -20L44 40Z${disc(7, [-43, -24])}${disc(8, [0, -40])}${disc(7, [43, -24])}`,
				lit: 'M-45 24L45 24L44 40L-44 40Z',
				line: 'M-45 22L45 22'
			})
	],
	bow: [
		'Bow',
		() =>
			piece({
				full: 'M0 -4C-20 -38 -50 -38 -50 -4C-50 26 -20 22 0 -4C20 -38 50 -38 50 -4C50 26 20 22 0 -4ZM-4 0L-30 48L-16 44L-8 50L4 2L8 50L16 44L30 48Z',
				lit: disc(10, [0, -4])
			})
	]
} as const satisfies Record<string, readonly [name: string, draw: (through: number) => Piece]>;

export type PieceId = keyof typeof SHAPES;
export const PIECES = Object.fromEntries(
	Object.entries(SHAPES).map(([id, [name]]) => [id, name])
) as Readonly<Record<PieceId, string>>;
export const isPiece = (id: unknown): id is PieceId =>
	typeof id === 'string' && Object.hasOwn(SHAPES, id);

const drawn = new Map<string, Piece>();

/**
 * A shape's parts. `through`: how far round its ring it is, from 0 to 1, which only the moon's
 * phases change by.
 */
export function pieceOf(id: PieceId, through = 0): Piece {
	const key = id === 'phases' ? `${id} ${n(through)}` : id;
	let found = drawn.get(key);
	if (!found) {
		found = SHAPES[id][1](through);
		drawn.set(key, found);
	}
	return found;
}
