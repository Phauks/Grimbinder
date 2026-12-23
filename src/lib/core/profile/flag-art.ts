/**
 * Each flag's drawing (`flags.ts`), ours from its published colours, in a box 30 wide and 20
 * high. A flag's colours are the flag, so they never follow the theme.
 */
import type { DrawnFlagId } from './flags.ts';

/** One shape, painted over those before it. */
export interface FlagShape {
	d: string;
	fill?: string;
	stroke?: string;
	width?: number;
}

export interface FlagArt {
	shapes: readonly FlagShape[];
	/** What a ring round a picture shows instead, where the flag's middle is what names it. */
	ring?: readonly FlagShape[];
	/** Where a ring cuts it: its left part, where that is what names it, else its middle. */
	side?: 'left';
}

const box = (x: number, y: number, width: number, height: number, fill: string): FlagShape => ({
	d: `M${x} ${y}h${width}v${height}h${-width}z`,
	fill
});
const field = (fill: string) => box(0, 0, 30, 20, fill);
const circle = (x: number, y: number, r: number) =>
	`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** Bands from the top, each as high as its share. Each runs on under the next, so no seam shows. */
function bands(...parts: (string | [colour: string, share: number])[]): FlagShape[] {
	const shares = parts.map((part) => (typeof part === 'string' ? ([part, 1] as const) : part));
	const total = shares.reduce((sum, [, share]) => sum + share, 0);
	let done = 0;
	return shares.map(([colour, share]) => {
		const y = (20 * done) / total;
		done += share;
		return box(0, y, 30, 20 - y, colour);
	});
}

const RAINBOW = bands('#e50000', '#ff8d00', '#ffee00', '#028121', '#004cff', '#770088');
const CHEVRONS = ['#000000', '#613915', '#5bcefa', '#f5a9b8', '#ffffff'].map((fill, i) => ({
	d: `M-10 0H${5 - i * 2.4}l10 10l-10 10H-10z`,
	fill
}));

export const FLAG_ART: Readonly<Record<DrawnFlagId, FlagArt>> = {
	pride: { shapes: RAINBOW },
	progress: { shapes: [...RAINBOW, ...CHEVRONS], side: 'left' },
	trans: { shapes: bands('#5bcefa', '#f5a9b8', '#ffffff', '#f5a9b8', '#5bcefa') },
	nonbinary: { shapes: bands('#fff433', '#ffffff', '#9b59d0', '#2d2d2d') },
	genderfluid: { shapes: bands('#ff75a2', '#f5f5f5', '#be18d6', '#2c2c2c', '#333ebd') },
	genderqueer: { shapes: bands('#b57edc', '#ffffff', '#4a8123') },
	agender: {
		shapes: bands('#000000', '#b9b9b9', '#ffffff', '#b8f483', '#ffffff', '#b9b9b9', '#000000')
	},
	intersex: {
		shapes: [field('#ffd800'), { d: circle(15, 10, 5), stroke: '#7902aa', width: 1.8 }],
		ring: [field('#ffd800'), { d: circle(15, 10, 9.1), stroke: '#7902aa', width: 0.7 }]
	},
	lesbian: { shapes: bands('#d52d00', '#ff9a56', '#ffffff', '#d362a4', '#a30262') },
	gay: { shapes: bands('#078d70', '#98e8c1', '#ffffff', '#7bade2', '#3d1a78') },
	bi: { shapes: bands(['#d60270', 2], ['#9b4f96', 1], ['#0038a8', 2]) },
	pan: { shapes: bands('#ff218c', '#ffd800', '#21b1ff') },
	ace: { shapes: bands('#000000', '#a3a3a3', '#ffffff', '#800080') },
	aro: { shapes: bands('#3da542', '#a7d379', '#ffffff', '#a9a9a9', '#000000') },
	disability: {
		shapes: [
			field('#585858'),
			...['#cf7280', '#eedf77', '#e9e9e9', '#7bc2e0', '#3bb07d'].map((stroke, i) => ({
				d: `M${i * 3.1 - 6.2} -2l30 26`,
				stroke,
				width: 2.3
			}))
		]
	},
	pirate: {
		shapes: [
			field('#111111'),
			{ d: 'M8.5 13.5l13 4M21.5 13.5l-13 4', stroke: '#ffffff', width: 1.6 },
			{ d: circle(15, 7.6, 4.6), fill: '#ffffff' },
			{ d: 'M12.6 10h4.8v3.8h-4.8z', fill: '#ffffff' },
			{ d: `${circle(13.2, 7.8, 1.2)}${circle(16.8, 7.8, 1.2)}`, fill: '#111111' }
		],
		// The ends of crossed bones, behind the picture.
		ring: [field('#111111'), { d: 'M5 0l20 20M25 0l-20 20', stroke: '#ffffff', width: 2.2 }]
	},
	racing: {
		shapes: [
			field('#ffffff'),
			...Array.from({ length: 24 }, (_, i) => [i % 6, Math.floor(i / 6)])
				.filter(([column, row]) => (column + row) % 2 === 0)
				.map(([column, row]) => box(column * 5, row * 5, 5, 5, '#111111'))
		]
	},
	midnight: {
		shapes: [
			field('#2a1a3e'),
			{ d: 'M17 4a6.5 6.5 0 1 0 4.5 9.5A5.8 5.8 0 0 1 17 4z', fill: '#e9c46a' }
		],
		// The picture sits in the moon's own curve.
		ring: [
			field('#2a1a3e'),
			{ d: circle(15, 10, 10), fill: '#e9c46a' },
			{ d: circle(16.3, 9, 9.5), fill: '#2a1a3e' }
		]
	}
};
