/**
 * The screens a table's maker drew (https://api.tabletopsimulator.com/ui/introUI/): one over the
 * whole view, and one on any object. The scripts read and change them by the ids of what is on
 * them (`UI_COMMANDS`), and what each person sees of them is `shown`.
 */
import { sizeOfPiece } from '../../open-table/pieces.ts';
import type { ScreenPart, TableScreen } from '../../open-table/screens.ts';
import { headingFrom, headingOf, liesDown } from '../lying.ts';
import { pictureLink, type Json } from '../save-json.ts';
import { assetsOf } from '../screen-pictures.ts';
import { UNIT } from '../to-table.ts';
import { GLOBAL, type LuaValue } from './lua.ts';
import {
	defaultsOf,
	handlersOf,
	isOff,
	lookOf,
	numbers,
	optionsOf,
	optionWords,
	partOf,
	yes,
	type ScreenRules
} from './screen-look.ts';
import { list, table, words } from './values.ts';
import type { Seat, Thing } from './things.ts';
import type { World } from './world.ts';
import { readXml, writeXml, type XmlNode } from './xml.ts';

interface Drawn {
	nodes: XmlNode[];
	/** The link of each picture, by the name the XML gives it. */
	assets: Map<string, string>;
}

/** What is called, whose it is, and what it is told. */
export interface ScreenCall {
	owner: string;
	name: string;
	value: string;
	id: string;
}

/** The id of the one over the whole view. */
export const VIEW_SCREEN = 'view';
/** Their game measures a screen over the whole view as if every window were this big. */
const VIEW = { width: 1920, height: 1080 };
/** How many of a screen's pixels are one of their units, on an object. */
const PIXELS = 100;

const everyNode = function* (nodes: readonly XmlNode[]): Generator<XmlNode> {
	for (const node of nodes) {
		yield node;
		yield* everyNode(node.children);
	}
};

const attribute = (node: XmlNode, name: string): string | undefined =>
	Object.keys(node.attributes).find((own) => own.toLowerCase() === name.toLowerCase());
function put(node: XmlNode, name: string, value: LuaValue): void {
	node.attributes[attribute(node, name) ?? name] = words(value);
}

function fromTable(raw: LuaValue): XmlNode[] {
	return list(raw).map((one) => {
		const { tag, attributes, value, children } = table(one);
		return {
			tag: words(tag) || 'Panel',
			attributes: Object.fromEntries(
				Object.entries(table(attributes)).map(([name, own]) => [name, words(own)])
			),
			text: words(value),
			children: fromTable(children)
		};
	});
}
const toTable = (nodes: readonly XmlNode[]): LuaValue =>
	nodes.map(({ tag, attributes, text: value, children }) => ({
		tag,
		attributes: { ...attributes },
		...(value ? { value } : {}),
		...(children.length ? { children: toTable(children) } : {})
	}));

/** The screens the scripts changed, each as a file has it, by the GUID of what it is on. */
export type KeptScreens = Record<string, { XmlUI: string; CustomUIAssets: Json[] }>;

const asFields = ({ nodes, assets }: Drawn) => ({
	XmlUI: writeXml(nodes),
	CustomUIAssets: [...assets].map(([Name, URL]) => ({ Name, URL }))
});
const asJson = (drawn: Drawn) => JSON.stringify(asFields(drawn));

export class Screens {
	readonly #drawn = new Map<string, Drawn>();
	readonly #ids = new WeakMap<XmlNode, number>();
	#nextId = 1;
	/**
	 * What people changed that the scripts are being told of: while they run, what they read is still
	 * as it was before, as there, and what they write themselves stands.
	 */
	readonly #changed = new Map<XmlNode, Map<string, LuaValue>>();
	/** The link of each picture that is in the room, and its file there. */
	readonly #pictures: Readonly<Record<string, string>>;
	readonly #missing: (name: string) => void;
	/** As the scripts had left those they changed, when they ran before. */
	readonly #kept: KeptScreens;
	/** What each was when it was taken up, to tell which are changed. */
	readonly #first = new Map<string, string>();

	constructor(
		pictures: Readonly<Record<string, string>> | undefined,
		kept: KeptScreens | undefined,
		missing: (name: string) => void
	) {
		this.#pictures = pictures ?? {};
		this.#kept = kept ?? {};
		this.#missing = missing;
	}

	/** Takes up the screen of the table itself, or of an object that came onto it. */
	open(owner: string, save: Json): void {
		if (this.#drawn.has(owner)) return;
		const own = (from: Json) => ({
			nodes: typeof from.XmlUI === 'string' ? readXml(from.XmlUI) : [],
			assets: assetsOf(from.CustomUIAssets)
		});
		const first = own(save);
		// One may list pictures for the screens its script is to make.
		const any = ({ nodes, assets }: Drawn) => nodes.length + assets.size > 0;
		if (any(first)) this.#first.set(owner, asJson(first));
		const drawn = this.#kept[owner] ? own(this.#kept[owner]) : first;
		if (any(drawn) || this.#kept[owner]) this.#drawn.set(owner, drawn);
	}
	/** Those the scripts changed, as the fields a file has them in. */
	changed(): KeptScreens {
		return Object.fromEntries(
			[...this.#drawn].flatMap(([owner, drawn]) =>
				asJson(drawn) === this.#first.get(owner) ? [] : [[owner, asFields(drawn)]]
			)
		);
	}
	forget(owner: string): void {
		this.#first.delete(owner);
		this.#drawn.delete(owner);
	}
	get any(): boolean {
		return this.#drawn.size > 0;
	}

	#write(node: XmlNode, name: string, value: LuaValue): void {
		this.#changed.get(node)?.delete(name.toLowerCase());
		put(node, name, value);
	}
	#change(node: XmlNode, name: string, value: LuaValue): void {
		const own = this.#changed.get(node) ?? new Map<string, LuaValue>();
		this.#changed.set(node, own.set(name.toLowerCase(), value));
	}
	/** The scripts were told, so what people changed stays, but for what the scripts wrote since. */
	told(): void {
		for (const [node, values] of this.#changed)
			for (const [name, value] of values) put(node, name, value);
		this.#changed.clear();
	}

	#of(owner: string): Drawn {
		const own = this.#drawn.get(owner) ?? { nodes: [], assets: new Map() };
		this.#drawn.set(owner, own);
		return own;
	}
	#find(owner: string, id: LuaValue): XmlNode | undefined {
		const wanted = words(id);
		if (!wanted) return undefined;
		for (const node of everyNode(this.#drawn.get(owner)?.nodes ?? []))
			if (node.attributes[attribute(node, 'id') ?? ''] === wanted) return node;
		return undefined;
	}

	/** What a command of `UI` does to the screen of `owner`, and answers. */
	command(owner: string, name: string, args: LuaValue[]): LuaValue {
		const [id, given, value] = args;
		const change = (on: XmlNode | undefined, run: (node: XmlNode) => void) => {
			if (!on) return false;
			run(on);
			return true;
		};
		switch (name) {
			case 'getAttribute': {
				const node = this.#find(owner, id);
				return node?.attributes[attribute(node, words(given)) ?? ''];
			}
			case 'getAttributes':
				return { ...this.#find(owner, id)?.attributes };
			case 'setAttribute':
				return change(this.#find(owner, id), (node) => this.#write(node, words(given), value));
			case 'setAttributes':
				return change(this.#find(owner, id), (node) => {
					for (const [own, to] of Object.entries(table(given))) this.#write(node, own, to);
				});
			case 'getValue': {
				const node = this.#find(owner, id);
				return node && (node.attributes[attribute(node, 'text') ?? ''] ?? node.text);
			}
			case 'setValue':
				return change(this.#find(owner, id), (node) => {
					this.#changed.get(node)?.delete('text');
					delete node.attributes[attribute(node, 'text') ?? ''];
					node.text = words(given);
				});
			case 'setClass':
				return change(this.#find(owner, id), (node) => put(node, 'class', given));
			case 'show':
			case 'hide':
				return change(this.#find(owner, id), (node) => put(node, 'active', name === 'show'));
			case 'getXml':
				return writeXml(this.#drawn.get(owner)?.nodes ?? []);
			case 'getXmlTable':
				return toTable(this.#drawn.get(owner)?.nodes ?? []);
			case 'setXml':
			case 'setXmlTable': {
				const own = this.#of(owner);
				const nodes = name === 'setXml' ? readXml(words(id)) : fromTable(id);
				this.#keepIds(own.nodes, nodes);
				own.nodes = nodes;
				// An empty list leaves them, as games pass one and go on using their pictures.
				const assets = assetsOf(list(given));
				if (assets.size) own.assets = assets;
				return true;
			}
			case 'getCustomAssets':
				return [...(this.#drawn.get(owner)?.assets ?? [])].map(([own, url]) => ({
					name: own,
					url
				}));
			case 'setCustomAssets':
				this.#of(owner).assets = assetsOf(list(id));
				return true;
			default:
				this.#missing(`UI.${name}`);
				return undefined;
		}
	}

	#idOf(node: XmlNode): number {
		const known = this.#ids.get(node) ?? this.#nextId++;
		this.#ids.set(node, known);
		return known;
	}

	/** One written anew where the same one was keeps its number, so a press on its way finds it. */
	#keepIds(was: readonly XmlNode[], now: readonly XmlNode[]): void {
		const same = (a: XmlNode, b: XmlNode) =>
			a.tag.toLowerCase() === b.tag.toLowerCase() &&
			['id', 'onClick', 'onValueChanged'].every(
				(name) => a.attributes[attribute(a, name) ?? ''] === b.attributes[attribute(b, name) ?? '']
			);
		for (const [index, node] of now.entries()) {
			const old = was[index];
			if (!old || !same(old, node)) continue;
			const known = this.#ids.get(old);
			if (known !== undefined) this.#ids.set(node, known);
			this.#keepIds(old.children, node.children);
		}
	}

	#rules({ nodes, assets }: Drawn, seats: readonly Seat[]): ScreenRules {
		const colours = new Map(seats.map((seat) => [seat.color.toLowerCase(), seat.member]));
		const host = seats.find((seat) => seat.host)?.member;
		for (const name of ['host', 'admin']) if (host) colours.set(name, host);
		return {
			defaults: defaultsOf(nodes),
			picture: (name) => this.#pictures[assets.get(name) ?? pictureLink(name) ?? ''],
			who: (visibility) => {
				const named = visibility.split(/[|,]/).map((one) => one.trim().toLowerCase());
				if (!named.some(Boolean)) return undefined;
				return [...new Set(named.flatMap((one) => colours.get(one) ?? []))];
			},
			id: (node) => this.#idOf(node),
			missing: (tag) => this.#missing(`<${tag}>`)
		};
	}

	/** Every screen there is to see now; the room sends each person their own part of them. */
	shown(world: World, nameOf: (thing: Thing) => string, far: boolean): TableScreen[] {
		return [...this.#drawn].flatMap(([owner, drawn]) => {
			const rules = this.#rules(drawn, world.seats);
			if (owner === GLOBAL) {
				const parts = drawn.nodes.flatMap((node) => partOf(node, rules) ?? []);
				return parts.length ? [{ id: VIEW_SCREEN, ...VIEW, parts }] : [];
			}
			const thing = world.things.get(owner);
			return thing ? onThing(world, thing, drawn, rules, nameOf, far) : [];
		});
	}

	/** What a press on this part calls, `told` once they ran; nothing when it is gone. */
	pressed(owner: string, part: number, value: string): ScreenCall[] {
		const drawn = this.#drawn.get(owner);
		const node = [...everyNode(drawn?.nodes ?? [])].find((one) => this.#ids.get(one) === part);
		if (!drawn || !node) return [];
		const defaults = defaultsOf(drawn.nodes);
		const calls = (on: XmlNode, told: string, index?: number): ScreenCall[] => {
			const look = lookOf(on, defaults);
			return handlersOf(on.tag.toLowerCase(), look).flatMap(
				(handler) => callOf(handler, owner, told, look.id ?? '', index) ?? []
			);
		};
		switch (node.tag.toLowerCase()) {
			case 'toggle':
				return this.#switch(drawn, node, value === 'True', calls);
			case 'togglebutton':
				return this.#switch(drawn, node, !yes(lookOf(node, defaults).ison), calls);
			case 'slider':
				this.#change(node, 'value', value);
				break;
			case 'inputfield':
				this.#change(node, 'text', value);
				break;
			case 'dropdown': {
				const at = Number(value);
				const { options } = optionsOf(node, lookOf(node, defaults));
				for (const [index, option] of options.entries())
					this.#change(option, 'selected', index === at);
				this.#change(node, 'value', at);
				return options[at] ? calls(node, optionWords(options[at]), at) : [];
			}
		}
		return calls(node, value);
	}

	/** Of the toggles in one group only one is on, and the group says which, counted from 0. */
	#switch(
		{ nodes }: Drawn,
		node: XmlNode,
		on: boolean,
		calls: (on: XmlNode, told: string) => ScreenCall[]
	): ScreenCall[] {
		const defaults = defaultsOf(nodes);
		const isToggle = ({ tag }: XmlNode) => /^toggle(?:button)?$/i.test(tag);
		const turn = (one: XmlNode, to: boolean) => {
			const told = to ? 'True' : 'False';
			this.#change(one, 'isOn', told);
			return calls(one, told);
		};
		const group = [...everyNode(nodes)].findLast(
			({ tag, children }) =>
				tag.toLowerCase() === 'togglegroup' && [...everyNode(children)].includes(node)
		);
		if (!group) return turn(node, on);
		if (!on) return yes(lookOf(group, defaults).allowswitchoff) ? turn(node, false) : [];
		const all = [...everyNode(group.children)].filter(isToggle);
		const before = all.filter((one) => one !== node && yes(lookOf(one, defaults).ison));
		return [
			...before.flatMap((one) => turn(one, false)),
			...turn(node, true),
			...calls(group, String(all.indexOf(node)))
		];
	}
}

/** As `name`, `name(what it is told)` or `another object's GUID/name`. */
function callOf(
	handler: string,
	owner: string,
	value: string,
	id: string,
	index?: number
): ScreenCall | undefined {
	const [, whose, name, given] =
		/^\s*(?:([^/()]+)\/)?\s*([^/()]+?)\s*(?:\(([\s\S]*)\))?\s*$/.exec(handler) ?? [];
	if (!name) return undefined;
	const told = given?.trim();
	return {
		owner: whose ? (whose.trim().toLowerCase() === 'global' ? GLOBAL : whose.trim()) : owner,
		name,
		value: told === 'selectedIndex' && index !== undefined ? String(index) : told || value,
		id
	};
}

/** The screen on an object, when that is on the table with the side it is on up. */
function onThing(
	world: World,
	thing: Thing,
	{ nodes }: Drawn,
	rules: ScreenRules,
	nameOf: (thing: Thing) => string,
	far: boolean
): TableScreen[] {
	const piece = world.pieceOf(thing);
	if (thing.away || piece?.holder !== undefined) return [];
	const down = piece ? !!piece.down : liesDown(thing.turned);
	// One turned over its side edge or its near edge is on the back of the object.
	const facing = (node: XmlNode) => {
		const [x = 0, y = 0] = numbers(lookOf(node, rules.defaults).rotation);
		return (Math.abs(x % 360) === 180) !== (Math.abs(y % 360) === 180);
	};
	const parts = nodes
		.filter((node) => !isOff(lookOf(node, rules.defaults).active) && facing(node) === down)
		.flatMap((node) => partOf(node, rules) ?? []);
	if (!parts.length) return [];

	// Makers turn what is on a card half round, as a card is there. Here the screen is turned.
	const half = Math.abs(parts[0].turn ?? 0) === 180;
	const upright = (half ? parts.map(halfRound) : parts).map(fromMiddle);
	const unit = (UNIT * (Math.abs(thing.scale.x) || 1)) / PIXELS;
	const own = piece ? sizeOfPiece(piece) : { width: PIXELS * unit, height: PIXELS * unit };
	const span = (d: 'dx' | 'dy', size: 'width' | 'height') => {
		const all = upright.flatMap((part) => {
			const given = neededBy(part, size);
			return given ? [given * (part.scale ?? 1) + 2 * Math.abs(part[d] ?? 0)] : [];
		});
		return Math.round(Math.min(Math.max(...all, all.length ? 1 : own[size] / unit), 10_000));
	};
	const at = piece ? { x: 0, y: 0 } : world.onOurs(thing.at);
	const turn = headingOf(thing.turned) - headingFrom(0, far) + (half ? 0 : 180);
	const round = (value: number) => Math.round(value * 100) / 100;
	return [
		{
			id: nameOf(thing),
			at: {
				...(piece ? { on: piece.id } : {}),
				x: round(at.x),
				y: round(at.y),
				turn: (Math.round(turn % 360) + 360) % 360,
				unit: Math.round(unit * 100_000) / 100_000
			},
			width: span('dx', 'width'),
			height: span('dy', 'height'),
			parts: upright
		}
	];
}

/** How wide or high a part is: as its maker said, or as what is in it needs; 0 when none say. */
function neededBy(part: ScreenPart, size: 'width' | 'height'): number {
	const own = part[size];
	if (own !== undefined) return typeof own === 'number' ? own : 0;
	const { parts = [], flow, cell, columns = parts.length, gap = 0, pad = [0, 0, 0, 0] } = part;
	const wide = size === 'width';
	const edges = wide ? pad[1] + pad[3] : pad[0] + pad[2];
	const row = (count: number, all: number) => all + Math.max(count - 1, 0) * gap + edges;
	if (flow === 'grid') {
		const count = wide ? columns : Math.ceil(parts.length / Math.max(columns, 1));
		return row(count, count * cell![wide ? 0 : 1]);
	}
	const each = parts.map((one) => {
		const moved = flow ? 0 : 2 * Math.abs((wide ? one.dx : one.dy) ?? 0);
		const needs = neededBy(one, size) * (one.scale ?? 1);
		return needs && needs + moved;
	});
	if (flow !== (wide ? 'row' : 'column')) return Math.max(...each, 0) && Math.max(...each) + edges;
	// Some of them take what is left, so how much they need together can't be told.
	return each.includes(0)
		? 0
		: row(
				each.length,
				each.reduce((sum, one) => sum + one, 0)
			);
}

/**
 * The same part, placed from the middle of the object: the room an edge or a corner is counted in
 * there is only `PIXELS` wide and high, whatever the size of what is on it.
 */
function fromMiddle({ hold, ...part }: ScreenPart): ScreenPart {
	if (!hold) return part;
	const moved = (by: number, [edge, size]: readonly [number, ScreenPart['width']]) =>
		Math.round(by + (edge / 100 - 0.5) * (PIXELS - (typeof size === 'number' ? size : PIXELS)));
	return {
		...part,
		dx: moved(part.dx ?? 0, [hold[0], part.width]),
		dy: moved(part.dy ?? 0, [hold[1], part.height])
	};
}

/** The same part of a screen that was turned half round: its place is counted the other way. */
function halfRound({ turn = 0, dx = 0, dy = 0, hold, ...part }: ScreenPart): ScreenPart {
	const left = (turn + 180) % 360;
	return {
		...part,
		...(left ? { turn: left } : {}),
		...(dx ? { dx: -dx } : {}),
		...(dy ? { dy: -dy } : {}),
		...(hold
			? { hold: [(100 - hold[0]) as 0 | 50 | 100, (100 - hold[1]) as 0 | 50 | 100] as const }
			: {})
	} as ScreenPart;
}
