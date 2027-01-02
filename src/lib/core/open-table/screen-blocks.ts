/**
 * A screen over the whole view, cut into the few parts of the view that have something on them:
 * most are a menu in one corner and a row of buttons along an edge, with nothing in between. Each
 * is then shown by itself, as large as there is room for.
 */
import type { ScreenLength, ScreenPart, TableScreen } from './screens.ts';

interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** One of them: what is on it, and where in the whole screen it is. */
export interface ScreenBlock extends Box {
	id: number;
	parts: ScreenPart[];
}

/** A screen, or only a block of it. */
export interface ShownScreen {
	screen: TableScreen;
	block?: ScreenBlock;
}

/** Parts nearer to each other than this, in the screen's own pixels, belong together. */
const NEAR = 12;

const lengthIn = (length: ScreenLength | undefined, whole: number): number =>
	length === undefined
		? whole
		: typeof length === 'number'
			? length
			: (parseFloat(length) / 100) * whole;

/** Where a part is, in a box that lays nothing out in rows. */
function boxOf({ width, height, hold = [50, 50], dx = 0, dy = 0 }: ScreenPart, within: Box): Box {
	const size = { width: lengthIn(width, within.width), height: lengthIn(height, within.height) };
	return {
		x: within.x + (hold[0] / 100) * (within.width - size.width) + dx,
		y: within.y + (hold[1] / 100) * (within.height - size.height) + dy,
		...size
	};
}

function scaled({ x, y, width, height }: Box, scale: number): Box {
	const [w, h] = [width * scale, height * scale];
	return { x: x + (width - w) / 2, y: y + (height - h) / 2, width: w, height: h };
}

/** What shows by itself, whatever is in it. */
const shows = ({ ground, picture, words, press, kind, line, scroll }: ScreenPart): boolean =>
	kind !== 'box' || !!(ground || picture || words || press || line || scroll);

/** Only holds others, each at a place of its own. */
const holdsOnly = (part: ScreenPart): boolean =>
	!shows(part) && !part.flow && !part.turn && (part.scale ?? 1) === 1;

interface Seen {
	box: Box;
	ids: number[];
}

function seenIn(parts: readonly ScreenPart[], within: Box): Seen[] {
	return parts.flatMap((part) => {
		const box = boxOf(part, within);
		if (holdsOnly(part)) return seenIn(part.parts ?? [], box);
		if (!shows(part) && !part.parts?.length) return [];
		return [{ box: scaled(box, part.scale ?? 1), ids: [part.id] }];
	});
}

const meet = (a: Box, b: Box): boolean =>
	a.x < b.x + b.width + NEAR &&
	b.x < a.x + a.width + NEAR &&
	a.y < b.y + b.height + NEAR &&
	b.y < a.y + a.height + NEAR;

function both(a: Seen, b: Seen): Seen {
	const [x, y] = [Math.min(a.box.x, b.box.x), Math.min(a.box.y, b.box.y)];
	return {
		box: {
			x,
			y,
			width: Math.max(a.box.x + a.box.width, b.box.x + b.box.width) - x,
			height: Math.max(a.box.y + a.box.height, b.box.y + b.box.height) - y
		},
		ids: [...a.ids, ...b.ids]
	};
}

/** Those that touch become one, and that one may touch others. */
function together(all: readonly Seen[]): Seen[] {
	const groups: Seen[] = [];
	for (const one of all) {
		let joined = one;
		for (let at = groups.findIndex((g) => meet(g.box, joined.box)); at >= 0;) {
			joined = both(groups.splice(at, 1)[0], joined);
			at = groups.findIndex((g) => meet(g.box, joined.box));
		}
		groups.push(joined);
	}
	return groups;
}

/** These parts with what they are in, which shows nothing of its own. */
const keeping = (parts: readonly ScreenPart[], ids: ReadonlySet<number>): ScreenPart[] =>
	parts.flatMap((part) => {
		if (ids.has(part.id)) return [part];
		const inside = holdsOnly(part) ? keeping(part.parts ?? [], ids) : [];
		return inside.length ? [{ ...part, parts: inside }] : [];
	});

/** A bare ground with nothing on it, such as one whose words are for someone else, says nothing. */
const saysSomething = (parts: readonly ScreenPart[]): boolean =>
	parts.some(
		({ kind, words, picture, press, parts: inside }) =>
			kind === 'bar' || words || picture || press || saysSomething(inside ?? [])
	);

/** A screen filled less than this is several with room between them. */
const SPREAD = 0.4;

/**
 * What to show of a screen that is opened large: the whole of it, or its blocks by themselves when
 * it lies on no piece and they are far apart, as together they would be too small to read. Nothing
 * when it says nothing, such as one whose buttons are all gone.
 */
export function largeBlocks(screen: TableScreen): (ScreenBlock | undefined)[] {
	if (!saysSomething(screen.parts)) return [];
	if (screen.at?.on !== undefined) return [undefined];
	const blocks = blocksOf(screen);
	const filled = blocks.reduce((sum, { width, height }) => sum + width * height, 0);
	return blocks.length && filled < SPREAD * screen.width * screen.height ? blocks : [undefined];
}

/**
 * Names a block by where it begins, from the screen's middle: that stays when its parts change, or
 * when others come and go.
 */
export const blockName = ({ id, width, height }: TableScreen, block?: ScreenBlock): string =>
	block ? `${id}:at:${Math.round(block.x - width / 2)}:${Math.round(block.y - height / 2)}` : id;

/** The block with this name, or the one that is there now; the whole screen when it isn't cut. */
export function blockNamed(
	screens: readonly TableScreen[],
	name: string | undefined
): ShownScreen | undefined {
	const [id, x, y] = name?.split(/:at:|:(?=-?\d+$)/) ?? [];
	const screen = screens.find((one) => one.id === id);
	if (!screen) return undefined;
	const [left, top] = [Number(x) + screen.width / 2 + 1, Number(y) + screen.height / 2 + 1];
	const blocks = largeBlocks(screen);
	if (!blocks.length) return undefined;
	if (x === undefined || !blocks[0]) return { screen };
	const block = blocks.find(
		(one) =>
			one &&
			left > one.x - 1 &&
			left < one.x + one.width + 1 &&
			top > one.y - 1 &&
			top < one.y + one.height + 1
	);
	return block && { screen, block };
}

/** From the top down, and from the left on the same height. */
export function blocksOf({ width, height, parts }: TableScreen): ScreenBlock[] {
	const view = { x: 0, y: 0, width, height };
	// What is off the edge of the view is hidden there too.
	const seen = seenIn(parts, view).flatMap(({ box, ids }) => {
		const [x, y] = [Math.max(box.x, 0), Math.max(box.y, 0)];
		const [right, foot] = [
			Math.min(box.x + box.width, width),
			Math.min(box.y + box.height, height)
		];
		return right - x >= 1 && foot - y >= 1
			? [{ box: { x, y, width: right - x, height: foot - y }, ids }]
			: [];
	});
	return together(seen)
		.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
		.map(({ box, ids }) => ({
			...box,
			id: Math.min(...ids),
			parts: keeping(parts, new Set(ids))
		}))
		.filter((block) => saysSomething(block.parts));
}
