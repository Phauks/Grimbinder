/** How a die of each number of sides is drawn from above, in a square of 100. */
import type { DieSides } from '#lib/core/open-table/live-parts.ts';

interface DieShape {
	outline: string;
	/** The edges seen inside it, round the side that is up. */
	edges: string;
	/** Where its number stands, how big, and how wide it may be. */
	middle: number;
	size: number;
	across: number;
}

const circle = (r: number): string =>
	`M${50 - r} 50a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** A shape of this many equal sides, its first corner straight up or turned by `turn` degrees. */
const even = (corners: number, r: number, turn = 0): string => {
	const points = Array.from({ length: corners }, (_, i) => {
		const angle = ((i * 360) / corners + turn - 90) * (Math.PI / 180);
		return `${(50 + r * Math.cos(angle)).toFixed(1)} ${(50 + r * Math.sin(angle)).toFixed(1)}`;
	});
	return `M${points.join('L')}Z`;
};
/** From each corner of one to the same corner of the other. */
const spokes = (corners: number, from: number, to: number, turn = 0): string =>
	Array.from({ length: corners }, (_, i) => {
		const angle = ((i * 360) / corners + turn - 90) * (Math.PI / 180);
		const at = (r: number) =>
			`${(50 + r * Math.cos(angle)).toFixed(1)} ${(50 + r * Math.sin(angle)).toFixed(1)}`;
		return `M${at(from)}L${at(to)}`;
	}).join('');

export const DIE_SHAPES: Readonly<Record<DieSides, DieShape>> = {
	2: { outline: circle(47), edges: circle(39), middle: 50, size: 46, across: 62 },
	4: {
		outline: 'M50 6L97 88L3 88Z',
		edges: '',
		middle: 62,
		size: 40,
		across: 46
	},
	6: {
		outline: 'M20 4H80Q96 4 96 20V80Q96 96 80 96H20Q4 96 4 80V20Q4 4 20 4Z',
		edges: '',
		middle: 50,
		size: 60,
		across: 78
	},
	8: {
		outline: even(6, 48),
		edges: 'M50 2L91.6 74L8.4 74Z',
		middle: 52,
		size: 34,
		across: 42
	},
	10: {
		outline: 'M50 2L96 42V60L50 98L4 60V42Z',
		edges: 'M50 2L78 60L50 74L22 60ZM78 60L96 60M22 60L4 60M50 74V98',
		middle: 48,
		size: 34,
		across: 38
	},
	12: {
		outline: even(10, 48),
		edges: even(5, 31) + spokes(5, 31, 48),
		middle: 51,
		size: 32,
		across: 40
	},
	20: {
		outline: even(6, 48),
		edges: `${even(3, 31)}M50 19L8.4 26M50 19L91.6 26M50 19V2M23.2 65.5L8.4 26M23.2 65.5L8.4 74M23.2 65.5L50 98M76.8 65.5L91.6 26M76.8 65.5L91.6 74M76.8 65.5L50 98`,
		middle: 53,
		size: 26,
		across: 30
	}
};

/** Where the dots of each side of a plain die are. */
const [L, M, R] = [26, 50, 74];
export const PIPS: readonly (readonly (readonly [number, number])[])[] = [
	[[M, M]],
	[
		[L, R],
		[R, L]
	],
	[
		[L, R],
		[M, M],
		[R, L]
	],
	[
		[L, L],
		[R, L],
		[L, R],
		[R, R]
	],
	[
		[L, L],
		[R, L],
		[M, M],
		[L, R],
		[R, R]
	],
	[
		[L, L],
		[L, M],
		[L, R],
		[R, L],
		[R, M],
		[R, R]
	]
];
