/**
 * Works out how each part of a maker's screen looks, from its attributes as the XML gives them
 * (https://api.tabletopsimulator.com/ui/attributes/), as the plain parts every device draws
 * (core/open-table/screens.ts). A name is read in any case, as makers write them every way.
 */
import { SCREEN_LOOK } from '../../open-table/piece-colours.ts';
import type { ScreenHold, ScreenLength, ScreenPart } from '../../open-table/screens.ts';
import { MAX_SCREEN_WORDS } from '../../open-table/screens.ts';
import { text } from '../save-json.ts';
import { color } from './values.ts';
import type { XmlNode } from './xml.ts';

/** An element's attributes by their names in small letters, its defaults among them. */
export type Look = Record<string, string>;

/** What a screen's `<Defaults>` say each kind of element, or each of a class, has. */
interface Default {
	tag: string;
	classes: string[];
	look: Look;
}
export interface ScreenRules {
	defaults: readonly Default[];
	/** The picture of this name as it is in the room. */
	picture: (name: string) => string | undefined;
	/** The members who may see it, for its `visibility`; everyone with none. */
	who: (visibility: string) => string[] | undefined;
	id: (node: XmlNode) => number;
	/** An element with nothing like it here, which is left out. */
	missing: (tag: string) => void;
}

const small = (attributes: Record<string, string>): Look =>
	Object.fromEntries(
		Object.entries(attributes).map(([name, value]) => [name.toLowerCase(), value])
	);
const classesOf = (look: Look) => (look.class ?? '').split(/\s+/).filter(Boolean);

export const defaultsOf = (nodes: readonly XmlNode[]): Default[] =>
	nodes
		.filter(({ tag }) => tag.toLowerCase() === 'defaults')
		.flatMap(({ children }) => children)
		.map(({ tag, attributes }) => {
			const look = small(attributes);
			const classes = classesOf(look);
			delete look.class;
			return { tag: tag.toLowerCase(), classes, look };
		})
		// What is for a class goes over what is for every one of its kind.
		.sort((a, b) => Number(a.classes.length > 0) - Number(b.classes.length > 0));

export function lookOf({ tag, attributes }: XmlNode, defaults: readonly Default[]): Look {
	const own = small(attributes);
	const classes = classesOf(own);
	const fits = defaults.filter(
		(one) =>
			one.tag === tag.toLowerCase() &&
			(!one.classes.length || one.classes.some((name) => classes.includes(name)))
	);
	return Object.assign({}, ...fits.map(({ look }) => look), own);
}

export const yes = (value: string | undefined) => value?.trim().toLowerCase() === 'true';
export const isOff = (value: string | undefined) => value?.trim().toLowerCase() === 'false';
const number = (value: string | undefined): number | undefined => {
	const read = value === undefined ? NaN : parseFloat(value);
	return Number.isFinite(read) ? read : undefined;
};
export const numbers = (value: string | undefined): number[] =>
	(value ?? '')
		.trim()
		.split(/[\s,]+/)
		.map((one) => parseFloat(one) || 0);

function lengthOf(value: string | undefined): ScreenLength | undefined {
	const read = number(value);
	if (read === undefined || read < 0) return undefined;
	return value!.trim().endsWith('%') ? `${Math.round(read * 10) / 10}%` : read;
}

const hex = (share: number) =>
	Math.round(Math.min(Math.max(share, 0), 1) * 255)
		.toString(16)
		.padStart(2, '0');
/** A colour by its name, as `#rgb` to `#rrggbbaa`, or `rgba` in shares of 1. */
export function colourOf(value: string | undefined): string | undefined {
	const own = value?.trim().toLowerCase();
	if (!own) return undefined;
	if (own === 'clear') return SCREEN_LOOK.clear;
	if (/^#(?:[\da-f]{6}|[\da-f]{8})$/.test(own)) return own;
	if (/^#[\da-f]{3,4}$/.test(own)) return own.replace(/[\da-f]/g, '$&$&');
	const parts = /^rgba?\(([^)]*)\)$/.exec(own)?.[1].split(',').map(Number);
	if (!parts) return color(own)?.hex;
	if (parts.length < 3 || parts.some(Number.isNaN)) return undefined;
	return `#${parts.slice(0, 4).map(hex).join('')}`;
}
const unseen = (colour: string | undefined) => !colour || /^#.{6}00$/.test(colour);

const ACROSS = { left: 0, center: 50, right: 100 } as const;
const DOWN = { upper: 0, middle: 50, lower: 100 } as const;
function holdOf(value: string | undefined): ScreenHold | undefined {
	const [, down, across] =
		/^\s*(upper|middle|lower)(left|center|right)\s*$/i.exec(value ?? '') ?? [];
	return down
		? [
				ACROSS[across.toLowerCase() as keyof typeof ACROSS],
				DOWN[down.toLowerCase() as keyof typeof DOWN]
			]
		: undefined;
}

/** How its elements are laid out, by its tag; with none they lie on top of each other. */
const FLOW: Record<string, ScreenPart['flow']> = {
	horizontallayout: 'row',
	row: 'row',
	verticallayout: 'column',
	tablelayout: 'column',
	gridlayout: 'grid'
};
const SCROLLS: Record<string, ScreenPart['scroll']> = {
	horizontalscrollview: 'x',
	verticalscrollview: 'y'
};
/** What each element is here. */
const KINDS: Record<string, ScreenPart['kind']> = {
	...Object.fromEntries(
		['panel', 'image', 'text', 'cell', 'mask', 'togglegroup']
			.concat(Object.keys(FLOW), Object.keys(SCROLLS))
			.map((tag) => [tag, 'box' as const])
	),
	button: 'button',
	togglebutton: 'button',
	toggle: 'toggle',
	slider: 'slider',
	dropdown: 'choice',
	inputfield: 'input',
	progressbar: 'bar'
};
/** One with a state of its own tells of each change; the rest, that they were clicked. */
const CHANGES = new Set(['toggle', 'togglebutton', 'slider', 'dropdown', 'inputfield']);
/** Where its maker gave none. */
const FONT_SIZE = 14;

const MARKS = /<\/?(?:color|size|b|i|material|quad)\b[^<>]*>/gi;
/** Its words, without the marks that colour or size a part of them, or one left by taking those. */
function wordsOf(look: Look, node: XmlNode): string {
	let words = (look.text ?? node.text).slice(0, 4 * MAX_SCREEN_WORDS);
	let before: string;
	do {
		before = words;
		words = words.replace(MARKS, '');
	} while (words !== before);
	return text(words).slice(0, MAX_SCREEN_WORDS);
}

/** What is called when it is pressed, moved, switched or written in, as the XML names it. */
export const handlersOf = (tag: string, look: Look): string[] =>
	(CHANGES.has(tag) || tag === 'togglegroup' ? ['onvaluechanged', 'onendedit'] : ['onclick'])
		.map((name) => look[name]?.trim() ?? '')
		.filter(Boolean);

/** The options of a drop-down, and which of them it is at. */
export function optionsOf(node: XmlNode, look: Look): { options: XmlNode[]; at: number } {
	const options = node.children.filter(
		({ tag, attributes }) => tag.toLowerCase() === 'option' && !isOff(small(attributes).active)
	);
	const marked = options.findIndex(({ attributes }) => yes(small(attributes).selected));
	const at = number(look.value) ?? marked;
	return { options, at: options[at] ? at : 0 };
}
export const optionWords = (option: XmlNode): string => wordsOf(small(option.attributes), option);

/** A count of pixels for each column of a table, as its maker wrote them; 0 is what is left. */
const columnsOf = (look: Look): number[] | undefined =>
	look.columnwidths?.trim() ? numbers(look.columnwidths) : undefined;
/** How wide each cell of a row is, one that spans some columns as wide as those together. */
function cellsOf(row: XmlNode, columns: readonly number[] | undefined, rules: ScreenRules) {
	let from = 0;
	return new Map(
		row.children.map((cell): [XmlNode, Partial<ScreenPart>] => {
			const span = Math.max(Math.round(number(lookOf(cell, rules.defaults).columnspan) ?? 1), 1);
			const own = columns?.slice(from, (from += span)) ?? [];
			return own.length && !own.includes(0)
				? [cell, { width: own.reduce((sum, one) => sum + one, 0), grow: 0 }]
				: [cell, { grow: span }];
		})
	);
}

function padOf(value: string | undefined): ScreenPart['pad'] {
	if (!value) return undefined;
	const [left, right = left, top = left, bottom = top] = numbers(value).map((one) =>
		Math.max(one, 0)
	);
	return [top, right, bottom, left];
}

/** Only what is there, so the usual takes no room. */
const some = <T extends object>(when: unknown, fields: T): Partial<T> => (when ? fields : {});

/** What an element gets from those it is in. */
interface Within {
	/** It is in a row, a column or a grid, which says where it goes. */
	laid?: boolean;
	/** Only one in its group can be on, and the group tells of it. */
	grouped?: boolean;
	/** The columns of the table it is a row of. */
	columns?: number[];
	table?: boolean;
	/** Its size as a cell of a table. */
	cell?: Partial<ScreenPart>;
}

/** This element with all in it, or nothing for one that isn't to be seen. */
export function partOf(
	node: XmlNode,
	rules: ScreenRules,
	{ laid = false, grouped = false, columns, table = false, cell }: Within = {}
): ScreenPart | undefined {
	const tag = node.tag.toLowerCase();
	const look = lookOf(node, rules.defaults);
	if (isOff(look.active) || tag === 'defaults') return undefined;
	const kind = KINDS[tag];
	if (!kind) {
		rules.missing(node.tag);
		return undefined;
	}
	const control = kind === 'toggle' || kind === 'slider';
	const who = rules.who(look.visibility ?? '');
	const [x = 0, y = 0] = numbers(look.position);
	const [ox = 0, oy = 0] = numbers(look.offsetxy);
	const [dx, dy] = [x + ox, -(y + oy)];
	const [turnX = 0, turnY = 0, turnZ = 0] = numbers(look.rotation);
	// Over and over again is the same as half round.
	const over = Math.abs(turnX % 360) === 180 && Math.abs(turnY % 360) === 180 ? 180 : 0;
	const turn = (over - turnZ) % 360;
	const scale = numbers(look.scale)[0] || 1;

	const press =
		handlersOf(tag, look).length > 0 || (grouped && (tag === 'toggle' || tag === 'togglebutton'));
	const tip = look.tooltip ? text(look.tooltip) : '';
	const picture = look.image ? rules.picture(look.image) : undefined;
	const words = wordsOf(look, node) || (look.image && !picture && press ? tip : '');
	const [first] = (look.colors ?? '').split('|');
	const on = yes(look.ison);
	const state = on ? look.selectedbackgroundcolor : look.deselectedbackgroundcolor;
	const own =
		tag === 'text' || control
			? undefined
			: (colourOf(state) ?? colourOf(first) ?? colourOf(look.color));
	const plain = (kind === 'button' && !picture) || kind === 'choice' || kind === 'input';
	const ground = own ?? (plain ? SCREEN_LOOK.box : undefined);
	const line = !unseen(ground) || picture || tag === 'text' ? colourOf(look.outline) : undefined;
	const flow = FLOW[tag];
	const cells = tag === 'row' ? cellsOf(node, columns, rules) : undefined;
	const choice = kind === 'choice' ? optionsOf(node, look) : undefined;
	const inside = {
		laid: !!flow,
		grouped: grouped || (tag === 'togglegroup' && handlersOf(tag, look).length > 0),
		table: tag === 'tablelayout',
		columns: columnsOf(look)
	};
	const parts = choice
		? []
		: node.children.flatMap(
				(child) => partOf(child, rules, { ...inside, cell: cells?.get(child) }) ?? []
			);
	const gap = number(look.spacing ?? look.cellspacing);
	const width = lengthOf(laid ? (look.preferredwidth ?? look.width) : look.width);
	const height = lengthOf(laid ? (look.preferredheight ?? look.height) : look.height);
	const hold = holdOf(look.rectalignment);
	const fit = yes(look.resizetextforbestfit);
	const [wide = 100, high = 100] = look.cellsize ? numbers(look.cellsize) : [];
	const count = Math.max(Math.round(number(look.constraintcount) ?? 2), 1);
	const across = /^fixed(column|row)count$/i.exec(look.constraint ?? '')?.[1].toLowerCase();
	const full = number(look.percentage) ?? 0;
	const many = /^multi/i.test(look.linetype ?? '');
	const only = { integer: 'whole', decimal: 'number' } as const;
	const takes = only[look.charactervalidation?.trim().toLowerCase() as keyof typeof only];
	return {
		id: rules.id(node),
		kind,
		...some(who, { who }),
		...some(!laid && hold, { hold }),
		...some(!laid && dx, { dx }),
		...some(!laid && dy, { dy }),
		...some(width !== undefined, { width }),
		...some(height !== undefined, { height }),
		...some(scale !== 1, { scale: Math.abs(scale) }),
		...some(turn, { turn }),
		...some(!picture && !unseen(ground), { ground }),
		...some(picture, { picture }),
		...some(picture && yes(look.preserveaspect), { whole: true as const }),
		...some(line, { line: { colour: line!, width: Math.abs(numbers(look.outlinesize)[0]) || 1 } }),
		...some(words, { words }),
		...some(words || plain, {
			size: (fit && number(look.resizetextmaxsize)) || number(look.fontsize) || FONT_SIZE,
			ink:
				colourOf(look.textcolor) ??
				(tag === 'text' ? colourOf(look.color) : undefined) ??
				SCREEN_LOOK.ink,
			to:
				holdOf(look.textalignment ?? look.alignment) ??
				([control || kind === 'choice' || kind === 'input' ? 0 : 50, many ? 0 : 50] as const),
			...some(/bold/i.test(look.fontstyle ?? ''), { bold: true as const }),
			...some(/italic/i.test(look.fontstyle ?? ''), { italic: true as const }),
			...some(fit, { fit: true as const })
		}),
		...some(flow, { flow }),
		...some(flow && gap, { gap }),
		...some(flow && !words, { to: holdOf(look.childalignment) ?? [0, 0] }),
		...some(flow && isOff(look.childforceexpandwidth), { hugX: true as const }),
		...some(flow && isOff(look.childforceexpandheight), { hugY: true as const }),
		...some(flow === 'grid', { cell: [Math.max(wide, 1), Math.max(high, 1)] as const }),
		...some(flow === 'grid' && across, {
			columns: across === 'row' ? Math.max(Math.ceil(parts.length / count), 1) : count
		}),
		...some(table && height !== undefined, { grow: 0 }),
		...cell,
		...some(SCROLLS[tag], { scroll: SCROLLS[tag] }),
		...some(flow && look.padding, { pad: padOf(look.padding) }),
		...some(press, { press: true as const }),
		...some(isOff(look.interactable) || yes(look.readonly), { off: true as const }),
		...some(CHANGES.has(tag) && on, { on: true as const }),
		...some(tag === 'toggle' && number(look.togglewidth), { tick: number(look.togglewidth) }),
		...some(tag === 'slider', {
			value: number(look.value) ?? 0,
			least: number(look.minvalue) ?? 0,
			most: number(look.maxvalue) ?? 1,
			...some(yes(look.wholenumbers), { steps: true as const })
		}),
		...some(choice, {
			options: choice?.options.map(optionWords),
			value: choice?.at
		}),
		...some(kind === 'input', {
			...some(look.placeholder, { hint: text(look.placeholder) }),
			...some(number(look.characterlimit), { longest: number(look.characterlimit) }),
			...some(many, { lines: true as const }),
			...some(takes, { only: takes })
		}),
		...some(kind === 'bar', {
			...{ value: full, least: 0, most: 100 },
			...some(colourOf(look.fillimagecolor), { fill: colourOf(look.fillimagecolor) }),
			...some(yes(look.showpercentagetext), { words: `${Math.round(full)}%` })
		}),
		...some(tip, { tip }),
		...some(parts.length, { parts })
	};
}
