/**
 * The pictures that carry the logo outside the app, drawn from its own shapes (`logo-art.ts` and
 * `moons/draw.ts`), so they never say or show anything the app's logo doesn't. Each is an SVG
 * here; `npm run brand:pictures` turns them into the PNGs that mail apps need.
 */
import { createHash } from 'node:crypto';
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';
import { LOGO_ART } from '../../src/lib/features/shell/logo-art.ts';
import { litPath, standing } from '../../src/lib/features/shell/moons/draw.ts';

const GOLD = '#f3cf8e';
const SKY = '#0e1434';
const SKY_LOW = '#182458';
const FAR = '#131c4a';
const NEAR = '#090c20';
const WALL = '#2c223a';
const TRIM = '#6b4a4c';
const LAMP = '#e6be64';
const DIM = '#a8782f';

const box = (x: number, y: number, width: number, height: number, fill: string) =>
	`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`;

/**
 * The logo in one colour, `height` tall with its middle at `mid` and its top at `y`. A name the
 * logo doesn't say yet leaves the moons alone, as on the loading screen.
 */
function logo(mid: number, y: number, height: number, colour: string): string {
	const named = BRAND.logoSays === APP_NAME;
	const { moonsBox, moonsY, moonRadius } = LOGO_ART;
	const middle = named ? LOGO_ART.width / 2 : moonsBox.left + moonsBox.width / 2;
	const scale = height / LOGO_ART.height;
	const moons = LOGO_ART.moons.map(
		(moon) =>
			`<circle cx="${moon.x}" cy="${moonsY}" r="${moonRadius}" opacity="0.2"/>` +
			`<path d="${litPath(moon, standing(false, moon))}"/>`
	);
	const letters = named ? `<path d="${LOGO_ART.letters}"/>` : '';
	return `<g fill="${colour}" transform="translate(${(mid - middle * scale).toFixed(2)} ${y}) scale(${scale.toFixed(4)})">${moons.join('')}${letters}</g>`;
}

/** Where the emails' stars are, and how large. */
const STARS: [x: number, y: number, size: number][] = [
	[34, 26, 1.6],
	[78, 62, 1.1],
	[52, 104, 1.3],
	[112, 22, 1.1],
	[126, 92, 1.7],
	[20, 74, 1],
	[98, 128, 1],
	[150, 48, 1],
	[646, 30, 1.2],
	[604, 58, 1.7],
	[628, 98, 1.1],
	[566, 24, 1.1],
	[552, 88, 1.3],
	[662, 70, 1],
	[584, 124, 1],
	[528, 50, 1]
];

/** A house in the street: a front, a step on its roof and its windows, lit or not. */
function house(x: number, width: number, height: number, step: number, windows: boolean[]): string {
	const top = STREET - height;
	const gap = width / (windows.length + 1);
	return [
		box(x, top, width, height, NEAR),
		box(x - 2, top, width + 4, 3, NEAR),
		step ? box(x + step, top - 7, width - 2 * step, 7, NEAR) : '',
		...windows.map((lit, index) =>
			box(x + gap * (index + 1) - 3.5, top + 11, 7, 11, lit ? LAMP : WALL)
		)
	].join('');
}

/** The size the emails show their picture at (worker/account/email-design.ts); it is twice as sharp. */
export const EMAIL_PICTURE_SIZE = { width: 680, height: 224 };
const { width: WIDTH, height: HEIGHT } = EMAIL_PICTURE_SIZE;
const STREET = HEIGHT - 12;

/** The saloon in the middle of the street, its doors open. */
function saloon(): string {
	const mid = WIDTH / 2;
	const window = (x: number, y: number, width: number, height: number) =>
		box(x, y, width, height, LAMP) + box(x + width / 2 - 1, y, 2, height, WALL);
	return [
		box(mid - 56, STREET - 58, 112, 58, WALL),
		box(mid - 38, STREET - 66, 76, 8, WALL),
		box(mid - 40, STREET - 68, 80, 3, TRIM),
		box(mid - 59, STREET - 59, 118, 3, TRIM),
		window(mid - 44, STREET - 50, 14, 13),
		window(mid - 7, STREET - 50, 14, 13),
		window(mid + 30, STREET - 50, 14, 13),
		box(mid - 64, STREET - 32, 128, 4, TRIM),
		window(mid - 46, STREET - 22, 22, 14),
		window(mid + 24, STREET - 22, 22, 14),
		box(mid - 11, STREET - 25, 22, 25, LAMP),
		box(mid - 11, STREET - 18, 9, 12, TRIM),
		box(mid + 2, STREET - 18, 9, 12, TRIM),
		...[-61, -18, 15, 58].map((x) => box(mid + x, STREET - 28, 3, 28, TRIM))
	].join('');
}

/** The top of every email: the logo in the night sky over the saloon's street. */
export function emailPicture(): string {
	const far = [
		[0, 74, 30],
		[150, 70, 26],
		[440, 90, 28],
		[600, 80, 32]
	];
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
		box(0, 0, WIDTH, HEIGHT, SKY),
		box(0, 152, WIDTH, HEIGHT - 152, SKY_LOW),
		...STARS.map(([x, y, size]) => `<circle cx="${x}" cy="${y}" r="${size}" fill="#fff8e4"/>`),
		...far.map(([x, wide, tall]) => box(x, STREET - tall, wide, tall, FAR)),
		house(26, 66, 42, 14, [true, false]),
		house(104, 50, 32, 0, [true]),
		house(170, 62, 48, 12, [false, true]),
		house(446, 56, 34, 0, [true, true]),
		house(516, 66, 46, 14, [false, true]),
		house(596, 58, 32, 10, [true]),
		saloon(),
		box(0, STREET, WIDTH, HEIGHT - STREET, NEAR),
		box(WIDTH / 2 - 18, STREET, 36, 3, DIM),
		logo(WIDTH / 2, 18, 104, GOLD),
		'</svg>'
	].join('');
}

/** The Worker's copy of the email picture: the PNG, and a mark of the drawing it was made from. */
export function emailPictureFile(png: string): string {
	const drawing = createHash('sha256').update(emailPicture()).digest('hex').slice(0, 16);
	return `/**
 * The picture at the top of every email: the app's logo in the night sky over the saloon's
 * street. A PNG in base64, as Email Service takes attachments. Written by \`npm run
 * brand:pictures\` from scripts/lib/brand-pictures.ts, never by hand (drawing ${drawing}).
 */
export const SALOON_PNG =
	'${png}';
`;
}
