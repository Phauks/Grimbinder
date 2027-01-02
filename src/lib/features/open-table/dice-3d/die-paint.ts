/** What a die is made of, painted: its colour, how it shines, and the numbers cut into it. */
import {
	CanvasTexture,
	MeshPhysicalMaterial,
	SRGBColorSpace,
	type MeshPhysicalMaterialParameters
} from 'three';
import type { DieSides } from '#lib/core/open-table/live-parts.ts';
import type { DiceLook } from '#lib/core/open-table/dice-looks.ts';
import type { Cell, DieSolid } from './die-solid.ts';

/** The photographs some looks are painted from. */
export type DicePhotos = Partial<Record<DiceLook, CanvasImageSource>>;

/** What a side shows instead of its number. */
export type PaintedFace =
	| { words: string }
	/** Cut into the side like a number, or, `whole`, printed over all of it. */
	| { picture: CanvasImageSource; whole?: boolean };

export interface DieStyle {
	look: DiceLook;
	colour: string;
	/** Of the numbers; each look has its own otherwise. */
	ink?: string;
	/** By side, counted from 0. */
	faces?: readonly (PaintedFace | undefined)[];
	/** Dice with the same key are painted once. */
	key: string;
}

export interface DiePaint {
	material: MeshPhysicalMaterial;
	dispose(): void;
}

interface Made {
	/** How it shines all over, and how rough its numbers are. */
	shine: MeshPhysicalMaterialParameters;
	rough: number;
	metal: number;
	/** The numbers are of metal set into it. */
	inlaid?: boolean;
	ink(colour: string): string;
	base(pen: CanvasRenderingContext2D, colour: string, photo: CanvasImageSource | undefined): void;
	/** Shows the grain of the photograph in the surface. */
	grain?: number;
}

const light = (colour: string): number => {
	const n = parseInt(colour.slice(1), 16);
	return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
};
const plainInk = (colour: string) => (light(colour) > 0.5 ? '#1b1410' : '#fffaf0');

/** The whole picture in this colour, with the photograph over it this way. */
function wash(
	pen: CanvasRenderingContext2D,
	colour: string,
	photo: CanvasImageSource | undefined,
	how: GlobalCompositeOperation,
	strength = 1,
	across = 2
): void {
	const { width, height } = pen.canvas;
	pen.fillStyle = colour;
	pen.fillRect(0, 0, width, height);
	if (!photo) return;
	pen.save();
	pen.globalCompositeOperation = how;
	pen.globalAlpha = strength;
	const size = Math.max(width, height) / across;
	for (let x = 0; x < width; x += size)
		for (let y = 0; y < height; y += size) pen.drawImage(photo, x, y, size, size);
	pen.restore();
}

const MADE: Record<DiceLook, Made> = {
	plain: {
		shine: { clearcoat: 0.5, clearcoatRoughness: 0.25 },
		rough: 0.42,
		metal: 0,
		ink: plainInk,
		base: (pen, colour) => wash(pen, colour, undefined, 'source-over')
	},
	resin: {
		shine: { clearcoat: 1, clearcoatRoughness: 0.03 },
		rough: 0.16,
		metal: 0,
		inlaid: true,
		ink: () => '#f3cf7a',
		base: (pen, colour, photo) => {
			wash(pen, colour, photo, 'overlay', 0.9, 1.4);
			wash2(pen, photo, 'screen', 0.28, 1);
		}
	},
	marble: {
		shine: { clearcoat: 0.9, clearcoatRoughness: 0.08 },
		rough: 0.25,
		metal: 0,
		ink: plainInk,
		base: (pen, colour, photo) => {
			if (light(colour) > 0.5) {
				wash(pen, colour, undefined, 'source-over');
				wash2(pen, photo, 'overlay', 0.35, 1.3, true);
			} else wash(pen, colour, photo, 'screen', 0.8, 1.3);
		}
	},
	wood: {
		shine: { clearcoat: 0.25, clearcoatRoughness: 0.5 },
		rough: 0.62,
		metal: 0,
		grain: 0.5,
		ink: plainInk,
		base: (pen, colour, photo) => {
			wash(pen, colour, photo, 'multiply', 0.85, 1.6);
			wash2(pen, photo, 'overlay', 0.5, 1.6);
		}
	},
	metal: {
		shine: {},
		rough: 0.34,
		metal: 1,
		grain: 0.12,
		ink: (colour) => (light(colour) > 0.5 ? '#120d0a' : '#f6efe2'),
		base: (pen, colour, photo) => wash(pen, colour, photo, 'overlay', 0.16, 1.2)
	},
	ivory: {
		shine: { clearcoat: 0.45, clearcoatRoughness: 0.3, sheen: 0.3 },
		rough: 0.42,
		metal: 0,
		ink: (colour) => (light(colour) > 0.6 ? '#6b4a16' : colour),
		base: (pen, _colour, photo) => wash(pen, '#efe2c4', photo, 'multiply', 0.28, 1.1)
	}
};

/** Another layer of the photograph over what is there. */
function wash2(
	pen: CanvasRenderingContext2D,
	photo: CanvasImageSource | undefined,
	how: GlobalCompositeOperation,
	strength: number,
	across: number,
	inverted = false
): void {
	if (!photo) return;
	const { width, height } = pen.canvas;
	const size = Math.max(width, height) / across;
	pen.save();
	pen.globalCompositeOperation = how;
	pen.globalAlpha = strength;
	if (inverted) pen.filter = 'invert(1)';
	for (let x = 0; x < width; x += size)
		for (let y = 0; y < height; y += size) pen.drawImage(photo, x, y, size, size);
	pen.restore();
}

/** Where the dots of a die of six are, from the middle, 1 being the edge. */
const DOTS: [number, number][][] = [
	[[0, 0]],
	[
		[-1, 1],
		[1, -1]
	],
	[
		[-1, 1],
		[0, 0],
		[1, -1]
	],
	[
		[-1, 1],
		[1, 1],
		[-1, -1],
		[1, -1]
	],
	[
		[-1, 1],
		[1, 1],
		[0, 0],
		[-1, -1],
		[1, -1]
	],
	[
		[-1, 1],
		[1, 1],
		[-1, 0],
		[1, 0],
		[-1, -1],
		[1, -1]
	]
];
/** How tall a number is, of the room inside its side. */
const TALL: Record<DieSides, number> = {
	2: 1.15,
	4: 1.15,
	6: 1.3,
	8: 1.3,
	10: 1.15,
	12: 1.3,
	20: 1.28
};

const canvasOf = (width: number, height: number): CanvasRenderingContext2D => {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [width, height];
	return canvas.getContext('2d')!;
};

/** The numbers, dots or pictures of every side, in one colour or their own. */
function drawMarks(
	pen: CanvasRenderingContext2D,
	{ cells, columns }: DieSolid,
	cellSize: number,
	sides: DieSides,
	style: DieStyle,
	colour: string,
	flat: boolean
): void {
	const half = cellSize / 2;
	const drawCell = ({ marks, inside }: Cell, at: number) => {
		for (const { side, x, y, round, size } of marks) {
			pen.save();
			pen.translate(
				((at % columns) + 0.5) * cellSize + x * half,
				(Math.floor(at / columns) + 0.5) * cellSize - y * half
			);
			pen.rotate(-round);
			pen.fillStyle = colour;
			const face = style.faces?.[side];
			const room = inside * half * size;
			if (face && 'picture' in face) {
				// A printed side is the whole of it, and has nothing cut into it.
				const wide = room * (face.whole ? 2 : 1.25);
				if (!flat) pen.drawImage(face.picture, -wide / 2, -wide / 2, wide, wide);
				else if (!face.whole) {
					const own = canvasOf(Math.ceil(wide), Math.ceil(wide));
					own.drawImage(face.picture, 0, 0, wide, wide);
					own.globalCompositeOperation = 'source-in';
					own.fillStyle = colour;
					own.fillRect(0, 0, wide, wide);
					pen.drawImage(own.canvas, -wide / 2, -wide / 2);
				}
			} else if (sides === 6 && !face) {
				for (const [dx, dy] of DOTS[side]) {
					pen.beginPath();
					pen.arc(dx * room * 0.52, -dy * room * 0.52, room * 0.185, 0, 2 * Math.PI);
					pen.fill();
				}
			} else {
				const words = face?.words ?? String(side + 1);
				let tall = room * TALL[sides] * (words.length > 1 ? 0.86 : 1);
				pen.font = `700 ${tall}px ${getComputedStyle(document.body).fontFamily}`;
				// Longer words are made to fit.
				tall *= Math.min(1, (room * 1.7) / pen.measureText(words).width);
				pen.font = `700 ${tall}px ${getComputedStyle(document.body).fontFamily}`;
				pen.textAlign = 'center';
				pen.textBaseline = 'alphabetic';
				const box = pen.measureText(words);
				const drop = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
				pen.fillText(words, 0, drop);
				// A 6 and a 9 look the same upside down.
				if (sides > 8 && /^[69]$/.test(words))
					pen.fillRect(-tall * 0.24, drop + tall * 0.09, tall * 0.48, tall * 0.08);
			}
			pen.restore();
		}
	};
	cells.forEach(drawCell);
}

const grey = (share: number) => {
	const part = Math.round(Math.min(Math.max(share, 0), 1) * 255);
	return `rgb(${part} ${part} ${part})`;
};

/** How many pixels across one side is painted. */
const CELL = 256;

/** The material of a die, painted for its solid. */
export function paintDie(
	solid: DieSolid,
	sides: DieSides,
	style: DieStyle,
	photos: DicePhotos
): DiePaint {
	const cellSize = CELL;
	const made = MADE[style.look];
	const [width, height] = [solid.columns * cellSize, solid.rows * cellSize];
	const ink = style.ink ?? made.ink(style.colour);
	const photo = photos[style.look];

	const colours = canvasOf(width, height);
	made.base(colours, style.colour, photo);
	// Edges are paler where hands have worn them.
	colours.save();
	colours.globalCompositeOperation = 'screen';
	colours.lineJoin = 'round';
	solid.cells.forEach(({ outline }, at) => {
		if (!outline.length) return;
		colours.beginPath();
		outline.forEach(([x, y], i) => {
			const px = ((at % solid.columns) + 0.5 + x / 2) * cellSize;
			const py = (Math.floor(at / solid.columns) + 0.5 - y / 2) * cellSize;
			if (i) colours.lineTo(px, py);
			else colours.moveTo(px, py);
		});
		colours.closePath();
		colours.strokeStyle = 'rgb(255 255 255 / 0.16)';
		colours.lineWidth = cellSize * 0.025;
		colours.stroke();
	});
	colours.restore();
	drawMarks(colours, solid, cellSize, sides, style, ink, false);

	const heights = canvasOf(width, height);
	heights.fillStyle = grey(0.7);
	heights.fillRect(0, 0, width, height);
	if (made.grain && photo) {
		heights.filter = 'grayscale(1)';
		wash2(heights, photo, 'overlay', made.grain, 1.6);
		heights.filter = 'none';
	}
	heights.filter = `blur(${cellSize / 170}px)`;
	drawMarks(heights, solid, cellSize, sides, style, grey(0.1), true);
	heights.filter = 'none';

	// Green is how rough it is and blue how much of a metal, as three.js reads them.
	const surface = canvasOf(width, height);
	const say = (rough: number, metal: number) =>
		`rgb(0 ${Math.round(rough * 255)} ${Math.round(metal * 255)})`;
	surface.fillStyle = say(made.rough, made.metal);
	surface.fillRect(0, 0, width, height);
	drawMarks(
		surface,
		solid,
		cellSize,
		sides,
		style,
		made.inlaid ? say(0.28, 1) : say(0.55, 0),
		true
	);

	const textured = (pen: CanvasRenderingContext2D, colour = false) => {
		const texture = new CanvasTexture(pen.canvas);
		if (colour) texture.colorSpace = SRGBColorSpace;
		texture.anisotropy = 4;
		return texture;
	};
	const [map, bumpMap, rough] = [textured(colours, true), textured(heights), textured(surface)];
	const material = new MeshPhysicalMaterial({
		map,
		bumpMap,
		bumpScale: 3,
		roughness: 1,
		metalness: 1,
		roughnessMap: rough,
		metalnessMap: rough,
		envMapIntensity: made.metal ? 1.6 : 0.8,
		...made.shine
	});
	return {
		material,
		dispose() {
			for (const part of [map, bumpMap, rough, material]) part.dispose();
		}
	};
}
