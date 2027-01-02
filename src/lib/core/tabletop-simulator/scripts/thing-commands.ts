/**
 * What each command a thing has does here, in Tabletop Simulator's scripts (commands.ts).
 */
import { clockSeconds, steppedClock, type ClockStep } from '../../open-table/live-parts.ts';
import { MAX_WORDS } from '../../open-table/pieces.ts';
import { headingOf, liesDown, type Place } from '../lying.ts';
import { isObject, objects, text, type Json } from '../save-json.ts';
import type { ThingButton } from './buttons.ts';
import {
	GLOBAL,
	isLuaFunction,
	isPlayer,
	isThing,
	NUMBERED,
	type Lua,
	type LuaValue,
	type ThingRef
} from './lua.ts';
import type { Screens } from './screens.ts';
import type { Notebook } from './notebook.ts';
import { color, isPlace, list, num, place, table, words, type Table } from './values.ts';
import type { Seat, Thing } from './things.ts';
import type { World } from './world.ts';

/** What a command may use besides the world: the script's own Lua, and time. */
export interface CommandHost {
	readonly world: World;
	readonly lua: Lua;
	/** Milliseconds since the scripts started. */
	readonly now: number;
	/** The time of day, in milliseconds, which a clock on the table runs by. */
	readonly time: number;
	readonly buttons: Map<string, ThingButton[]>;
	readonly screens: Screens;
	readonly notebook: Notebook;
	/** Shows this to everyone, or to one person. */
	say(words: string, loud: boolean, to?: Seat): void;
	missing(name: string): void;
	/** Opens the script of something that came out of a bag, or was copied. */
	started(thing: Thing): void;
	/** It was rolled, by this colour when there is one, and is on its way for a moment. */
	rolled(thing: Thing, by?: string): void;
	isRolling(thing: Thing): boolean;
	/** Gives whoever plays one colour another that nobody has; false when that can't be. */
	reseat(from: string, to: string): boolean;
	wait(waiting: Omit<Waiting, 'id'>): number;
	stopWaiting(which: (waiting: Waiting) => boolean): boolean;
}

export interface Waiting {
	id: number;
	run: () => void;
	/** When, in milliseconds since the start, or whenever this holds. */
	at?: number;
	when?: () => boolean;
	/** For `when`: given up at `at`, with this. */
	otherwise?: () => void;
	every?: number;
	/** How many more times; below 0 for ever. */
	times?: number;
	/** A Timer's own name. */
	name?: string;
}

type ThingCommand = (host: CommandHost, thing: Thing, args: LuaValue[]) => LuaValue;
export type Command = (host: CommandHost, args: LuaValue[]) => LuaValue;

export const ref = (thing: Thing | undefined): ThingRef | undefined =>
	thing && { guid: thing.guid };
export const refs = (things: Iterable<Thing>): ThingRef[] =>
	[...things].map(({ guid }) => ({ guid }));
export const vector = ({ x, y, z }: Place): Table => ({ x, y, z });
export const FRAME = 1000 / 60;
export const NONE = { x: 0, y: 0, z: 0 };
export const ONE = { x: 1, y: 1, z: 1 };

/** Its kind, as `type` and the older `tag` name it. */
const TYPES: [RegExp, string][] = [
	[/^Card/, 'Card'],
	[/^Deck/, 'Deck'],
	[/Infinite_Bag/, 'Infinite'],
	[/Bag/, 'Bag'],
	[/^Custom_Tile|^Custom_Token/, 'Tile'],
	[/^Custom_Board|board/i, 'Board'],
	[/^Figurine/, 'Figurine'],
	[/^Die_|^Custom_Dice/, 'Dice'],
	[/^Quarter$/, 'Coin'],
	[/^Digital_Clock/, 'Clock'],
	[/^Block/, 'Block'],
	[/^Chip_/, 'Chip'],
	[/^ScriptingTrigger/, 'Scripting'],
	[/^HandTrigger/, 'Hand'],
	[/^FogOfWar/, 'Fog'],
	[/^3DText/, '3D Text'],
	[/^Counter/, 'Counter'],
	[/^Notecard/, 'Notecard'],
	[/^Custom_Model|^Custom_Assetbundle/, 'Generic']
];
/** What a model its maker brought is used as, by its `TypeIndex`. */
const MODELS = ['Generic', 'Figurine', 'Dice', 'Coin', 'Board', 'Chip', 'Bag', 'Infinite'];
function typeOf(host: CommandHost, thing: Thing): string {
	const piece = host.world.pieceOf(thing);
	if (piece?.shape === 'card') return piece.pile.length > 1 ? 'Deck' : 'Card';
	const name = String(thing.save.Name ?? '');
	const model = [thing.save.CustomMesh, thing.save.CustomAssetbundle].find(isObject);
	if (model) return MODELS[num(model.TypeIndex as LuaValue, 0)] ?? 'Generic';
	return TYPES.find(([pattern]) => pattern.test(name))?.[1] ?? 'Generic';
}

export const thingIn = (host: CommandHost, value: LuaValue): Thing | undefined =>
	isThing(value) ? host.world.things.get(value.guid) : undefined;

/** The person of a colour, by its name or as `Player` gives them. */
export const seatIn = (host: CommandHost, value: LuaValue): Seat | undefined =>
	host.world.seatOf(isPlayer(value) ? value.player : words(value));

/** Runs a function once something is ready: from a script, or one of `owner`'s by its name. */
export function after(
	host: CommandHost,
	callback: LuaValue,
	owner: LuaValue,
	args: LuaValue[]
): void {
	if (!callback) return;
	host.wait({
		at: host.now + 2 * FRAME,
		run: () => {
			if (isLuaFunction(callback)) host.lua.run(callback, args);
			else host.lua.call(isThing(owner) ? owner.guid : GLOBAL, words(callback), args);
		}
	});
}

/** Moves and turns it as these ask, once it has come out of somewhere. */
function putAs(host: CommandHost, thing: Thing, how: Table): void {
	const { world } = host;
	if (isPlace(how.rotation)) world.turn(thing, place(how.rotation, thing.turned));
	if (how.flip === true) world.turn(thing, { ...thing.turned, z: thing.turned.z + 180 });
	if (isPlace(how.scale)) world.resize(thing, place(how.scale, thing.scale));
}

function take(host: CommandHost, thing: Thing, args: LuaValue[]): LuaValue {
	const { world } = host;
	const how = table(args[0]);
	const inside = world.contents(thing);
	const saves = inside.map((item) => world.saveOf(item));
	const last = typeOf(host, thing) === 'Bag' && how.top !== false;
	const at =
		how.guid !== undefined
			? saves.findIndex((save) => save.GUID === how.guid)
			: how.index !== undefined
				? num(how.index, 0)
				: last || how.top === false
					? inside.length - 1
					: 0;
	const to = isPlace(how.position) ? place(how.position, thing.at) : undefined;
	const out = world.take(thing, at, to);
	if (!out) return undefined;
	if (!world.things.has(thing.guid)) world.ended = { guid: thing.guid, now: host.now };
	return tookOut(host, out, how);
}

function tookOut(host: CommandHost, out: Thing, how: Table): LuaValue {
	putAs(host, out, how);
	host.started(out);
	after(host, how.callback_function ?? how.callback, how.callback_owner, [ref(out)]);
	return ref(out);
}

/** The last card of a deck that is no longer one: a script emptying it takes that card too. */
export function takeLast(host: CommandHost, guid: string, [given]: LuaValue[]): LuaValue {
	const { world } = host;
	const how = table(given);
	const last = world.remainders.get(guid);
	// Later on it is just a card, which someone may have picked up.
	if (!last || world.ended?.guid !== guid || world.ended.now !== host.now) return undefined;
	if (!world.things.has(last.guid) || (how.guid !== undefined && how.guid !== last.guid))
		return undefined;
	world.ended = undefined;
	world.move(last, isPlace(how.position) ? place(how.position, last.at) : last.at);
	return tookOut(host, last, how);
}

/** One each to these people, as many times as asked. */
function deal(host: CommandHost, thing: Thing, [count, to]: LuaValue[]): LuaValue {
	const { world } = host;
	const one = to === undefined || words(to) === 'Seated' ? undefined : seatIn(host, to);
	if (to !== undefined && words(to) !== 'Seated' && !one) return false;
	const seats = one ? [one] : world.seats;
	let from: Thing | undefined = thing;
	for (let round = 0; round < Math.min(num(count, 1), 200); round++)
		for (const { color: name } of seats) {
			const hand = world.hand(name)?.at;
			if (!hand || !from) return false;
			const [, second] = world.contents(from);
			const out: Thing | undefined = world.contents(from).length
				? world.take(from, 0, { ...hand })
				: from;
			// The last card is the deck itself.
			if (out === from) world.move(from, { ...hand });
			if (out) world.turn(out, { ...out.turned, z: 0 });
			if (out === from) from = undefined;
			else if (!world.things.has(from.guid))
				from = second && world.things.get(String(world.saveOf(second).GUID));
		}
	return true;
}

function setName(host: CommandHost, thing: Thing, [name]: LuaValue[]): LuaValue {
	thing.save.Nickname = words(name);
	const shown = text(words(name)).replace(/\s+/g, ' ').slice(0, MAX_WORDS).trim();
	const piece = host.world.pieceOf(thing);
	if (!piece || (piece.shape === 'card' && piece.pile.length > 1)) return true;
	host.world.repaint(thing, ({ front, ...sides }) => {
		const { words: _words, ...rest } = front;
		void _words;
		return { ...sides, front: shown ? { ...rest, words: shown } : rest };
	});
	return true;
}

/** A button or a box to write in, added to those on this thing. */
const addButton =
	(kind: ThingButton['kind']): ThingCommand =>
	(host, thing, [given]) => {
		const own = host.buttons.get(thing.guid) ?? [];
		host.buttons.set(thing.guid, [...own, { kind, given: table(given) }]);
		return true;
	};
const editButton =
	(kind: ThingButton['kind']): ThingCommand =>
	(host, thing, [given]) => {
		const own = host.buttons.get(thing.guid) ?? [];
		const { index, ...rest } = table(given);
		const button = own.filter((b) => b.kind === kind)[num(index, 0)];
		if (!button) return false;
		host.buttons.set(
			thing.guid,
			own.map((b) => (b === button ? { kind, given: { ...b.given, ...rest } } : b))
		);
		return true;
	};
const removeButton =
	(kind: ThingButton['kind']): ThingCommand =>
	(host, thing, [index]) => {
		const own = host.buttons.get(thing.guid) ?? [];
		const button = own.filter((b) => b.kind === kind)[num(index, 0)];
		host.buttons.set(
			thing.guid,
			own.filter((b) => b !== button)
		);
		return !!button;
	};
const clearButtons =
	(kind: ThingButton['kind']): ThingCommand =>
	(host, thing) => {
		const own = host.buttons.get(thing.guid) ?? [];
		host.buttons.set(
			thing.guid,
			own.filter((b) => b.kind !== kind)
		);
		return true;
	};
const getButtons =
	(kind: ThingButton['kind']): ThingCommand =>
	(host, thing) => {
		const own = (host.buttons.get(thing.guid) ?? []).filter((b) => b.kind === kind);
		return own.length ? own.map(({ given }, index) => ({ ...given, index })) : undefined;
	};

const setPlace: ThingCommand = ({ world }, thing, [to]) => {
	world.move(thing, place(to, thing.at));
	return true;
};
const setTurn: ThingCommand = ({ world }, thing, [to]) => {
	world.turn(thing, place(to, thing.turned));
	return true;
};
const add = (a: Place, b: Place): Place => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** One of its own directions, or a place told from its middle, on the table. */
function outward({ turned }: Thing, { x, y, z }: Place): Place {
	const angle = (headingOf(turned) * Math.PI) / 180;
	const up = liesDown(turned) ? -1 : 1;
	return {
		x: x * up * Math.cos(angle) + z * Math.sin(angle),
		y: y * up,
		z: -x * up * Math.sin(angle) + z * Math.cos(angle)
	};
}
function inward(thing: Thing, { x, y, z }: Place): Place {
	const angle = (headingOf(thing.turned) * Math.PI) / 180;
	const up = liesDown(thing.turned) ? -1 : 1;
	return {
		x: up * (x * Math.cos(angle) - z * Math.sin(angle)),
		y: y * up,
		z: x * Math.sin(angle) + z * Math.cos(angle)
	};
}
const scaled = (a: Place, b: Place): Place => ({ x: a.x * b.x, y: a.y * b.y, z: a.z * b.z });

const field =
	(name: string): ThingCommand =>
	(_host, { save }) =>
		words(save[name] as LuaValue);
const setField =
	(name: string): ThingCommand =>
	(_host, { save }, [value]) => {
		save[name] = words(value);
		return true;
	};

const quantity = (host: CommandHost, thing: Thing): number => {
	const piece = host.world.pieceOf(thing);
	const many = host.world.contents(thing).length;
	return many || (piece && piece.shape === 'bag') ? many : -1;
};

function valueOf({ world, time }: CommandHost, thing: Thing): LuaValue {
	const { save } = thing;
	const { counter, clock } = world.pieceOf(thing) ?? {};
	if (counter !== undefined) return counter;
	if (clock) return clockSeconds(clock, time);
	if (isObject(save.Counter)) return num(save.Counter.value as LuaValue, 0);
	return (
		world.sideValue(thing) ??
		(save.Value as LuaValue) ??
		(isObject(save.Text) ? words(save.Text.Text as LuaValue) : 0)
	);
}
function setValue(host: CommandHost, thing: Thing, [value]: LuaValue[]): LuaValue {
	const { world } = host;
	const { save } = thing;
	const { counter, clock } = world.pieceOf(thing) ?? {};
	const number = num(value, 0);
	if (counter !== undefined) world.setLive(thing, { counter: number });
	else if (clock) stepClock(host, thing, { to: 'down', seconds: Math.round(number) });
	if (isObject(save.Counter)) save.Counter = { ...save.Counter, value: number };
	else if (isObject(save.Text)) save.Text = { ...save.Text, Text: words(value) };
	else if (!clock && !world.showSide(thing, typeof value === 'number' ? value : words(value)))
		save.Value = value;
	return true;
}
function stepClock({ world, time }: CommandHost, thing: Thing, step: ClockStep): boolean {
	const clock = world.pieceOf(thing)?.clock;
	if (!clock) return false;
	const next = steppedClock(clock, step, time);
	if (next !== clock) world.setLive(thing, { clock: next });
	return true;
}
/** Rolls a die, or mixes what is in a pile or a bag. */
function shake(host: CommandHost, thing: Thing, [by]: LuaValue[]): LuaValue {
	const rolled = host.world.roll(thing);
	if (rolled || host.world.shuffle(thing)) host.rolled(thing, words(by) || undefined);
	return true;
}

const tagsOf = ({ save }: Thing): string[] =>
	Array.isArray(save.Tags) ? save.Tags.filter((tag) => typeof tag === 'string') : [];
const tagIn = (value: LuaValue) => words(value).toLowerCase();
export const tagged = (thing: Thing, tag: LuaValue) =>
	tagsOf(thing).some((own) => own.toLowerCase() === tagIn(tag));

/** A thing as its file would have it now. */
function dataOf(host: CommandHost, thing: Thing): LuaValue {
	const { at, turned, scale, save } = thing;
	const clean = JSON.parse(JSON.stringify(save)) as Table;
	const { counter } = host.world.pieceOf(thing) ?? {};
	return {
		...clean,
		...(counter === undefined ? {} : { Counter: { value: counter } }),
		GUID: thing.guid,
		Transform: {
			...{ posX: at.x, posY: at.y, posZ: at.z, rotX: turned.x, rotY: turned.y, rotZ: turned.z },
			...{ scaleX: scale.x, scaleY: scale.y, scaleZ: scale.z }
		}
	};
}

/** As a table, what else an object can be is counted by number: `States[2]`. */
const statesByNumber = (data: LuaValue): LuaValue =>
	JSON.parse(JSON.stringify(data), (key, value: unknown) =>
		key === 'States' && isObject(value)
			? Object.fromEntries(Object.entries(value).map(([n, state]) => [NUMBERED + n, state]))
			: value
	);

function clone(host: CommandHost, thing: Thing, [how]: LuaValue[]): LuaValue {
	const { world } = host;
	const piece = world.pieceOf(thing);
	const { id: _id, x: _x, y: _y, z: _z, holder: _holder, ...rest } = piece ?? ({} as never);
	void [_id, _x, _y, _z, _holder];
	const copy = world.add(dataOf(host, thing) as Json, piece && rest);
	const { position, ...others } = table(how);
	world.move(
		copy,
		isPlace(position) ? place(position, thing.at) : add(thing.at, { x: 2, y: 0, z: 0 })
	);
	putAs(host, copy, others);
	host.started(copy);
	return ref(copy);
}

const yes: ThingCommand = () => true;
const no: ThingCommand = () => false;
const empty: ThingCommand = () => [];

export const THING: Record<string, ThingCommand> = {
	getGUID: (_host, { guid }) => guid,
	getName: field('Nickname'),
	setName,
	getDescription: field('Description'),
	setDescription: setField('Description'),
	getGMNotes: field('GMNotes'),
	setGMNotes: setField('GMNotes'),
	getLuaScript: field('LuaScript'),
	setLuaScript: setField('LuaScript'),

	getPosition: (_host, { at }) => vector(at),
	setPosition: setPlace,
	setPositionSmooth: setPlace,
	translate: ({ world }, thing, [by]) => {
		world.move(thing, add(thing.at, place(by, NONE)));
		return true;
	},
	getRotation: (_host, { turned }) => vector(turned),
	getRotationSmooth: () => undefined,
	getPositionSmooth: () => undefined,
	setRotation: setTurn,
	setRotationSmooth: setTurn,
	rotate: ({ world }, thing, [by]) => {
		world.turn(thing, add(thing.turned, place(by, NONE)));
		return true;
	},
	getScale: (_host, { scale }) => vector(scale),
	setScale: ({ world }, thing, [to]) => {
		const all = num(to, NaN);
		world.resize(thing, Number.isNaN(all) ? place(to, thing.scale) : { x: all, y: all, z: all });
		return true;
	},
	scale: ({ world }, thing, [by]) => {
		const all = num(by, NaN);
		const each = Number.isNaN(all) ? place(by, ONE) : { x: all, y: all, z: all };
		world.resize(thing, scaled(thing.scale, each));
		return true;
	},
	getTransformForward: (_host, thing) => vector(outward(thing, { x: 0, y: 0, z: 1 })),
	getTransformRight: (_host, thing) => vector(outward(thing, { x: 1, y: 0, z: 0 })),
	getTransformUp: (_host, thing) => vector(outward(thing, { x: 0, y: 1, z: 0 })),
	/** Where things fall into place on it: makers look there for what lies on a board. */
	getSnapPoints: (_host, { save }) =>
		objects(save.AttachedSnapPoints).map((point) => ({
			position: vector(place(point.Position as LuaValue, NONE)),
			rotation: vector(place(point.Rotation as LuaValue, NONE)),
			rotation_snap: isObject(point.Rotation),
			tags: Array.isArray(point.Tags) ? point.Tags.map(text) : []
		})),
	positionToWorld: (_host, thing, [at]) =>
		vector(add(thing.at, outward(thing, scaled(place(at, NONE), thing.scale)))),
	positionToLocal: (_host, thing, [at]) => {
		const { x, y, z } = place(at, NONE);
		const from = inward(thing, { x: x - thing.at.x, y: y - thing.at.y, z: z - thing.at.z });
		const { scale } = thing;
		return { x: from.x / (scale.x || 1), y: from.y / (scale.y || 1), z: from.z / (scale.z || 1) };
	},
	getBounds: ({ world }, thing) => {
		const { x, z } = world.reach(thing);
		return {
			center: vector(thing.at),
			size: { x, y: 0.2, z },
			offset: vector(NONE)
		};
	},
	getBoundsNormalized: (host, thing) => THING.getBounds(host, thing, []),
	isSmoothMoving: no,
	isDestroyed: no,

	getLock: (_host, { save }) => save.Locked === true,
	setLock: ({ world }, thing, [on]) => {
		world.lock(thing, on === true);
		return true;
	},
	lock: ({ world }, thing) => {
		world.lock(thing, true);
		return true;
	},
	unlock: ({ world }, thing) => {
		world.lock(thing, false);
		return true;
	},

	flip: ({ world }, thing) => {
		world.turn(thing, { ...thing.turned, z: thing.turned.z + 180 });
		return true;
	},
	shuffle: ({ world }, thing) => world.shuffle(thing),
	randomize: shake,
	roll: (host, thing) => shake(host, thing, []),
	takeObject: take,
	putObject: (host, thing, [other]) => {
		const added = thingIn(host, other);
		if (!added || !host.world.putIn(thing, added)) return ref(thing);
		// Two cards made a deck, which is on the table where the first of them was.
		return host.world.things.has(thing.guid) ? ref(thing) : ref(host.world.latest);
	},
	reset: (host, thing) => host.world.empty(thing),
	deal,
	dealToAll: (host, thing, [count]) => deal(host, thing, [count]),
	getQuantity: quantity,
	getObjects: (host, thing) => {
		if (typeOf(host, thing) === 'Scripting') return refs(host.world.inZone(thing));
		return host.world.contents(thing).map((item, index) => {
			const save = host.world.saveOf(item);
			const named = (name: string) => words(save[name] as LuaValue);
			return {
				index,
				guid: named('GUID'),
				name: named('Nickname'),
				nickname: named('Nickname'),
				description: named('Description'),
				gm_notes: named('GMNotes'),
				lua_script: named('LuaScript'),
				lua_script_state: named('LuaScriptState'),
				memo: named('Memo'),
				tags: tagsOf({ save } as Thing)
			};
		});
	},
	destruct: (host, thing) => {
		host.world.remove(thing);
		host.buttons.delete(thing.guid);
		return true;
	},
	destroy: (host, thing) => THING.destruct(host, thing, []),
	// The thing named, or with none the one it is called on.
	destroyObject: (host, thing, [other]) => {
		const gone = other === undefined ? thing : thingIn(host, other);
		return gone ? THING.destruct(host, gone, []) : false;
	},
	clone,
	reload: (host, thing) => {
		host.started(thing);
		return ref(thing);
	},

	getColorTint: (_host, { save }) => {
		const tint = isObject(save.ColorDiffuse) ? (save.ColorDiffuse as Table) : {};
		return { r: num(tint.r, 1), g: num(tint.g, 1), b: num(tint.b, 1), a: num(tint.a, 1) };
	},
	setColorTint: ({ world }, thing, [to]) => {
		const tint = color(to);
		if (!tint) return false;
		const part = (at: number) => parseInt(tint.hex.slice(at, at + 2), 16) / 255;
		thing.save.ColorDiffuse = { r: part(1), g: part(3), b: part(5), a: tint.alpha };
		if (world.pieceOf(thing)?.pile[0].front.picture) return true;
		world.repaint(thing, ({ front, back, ...sides }) => ({
			...sides,
			front: { ...front, colour: tint.hex },
			back: { ...back, colour: tint.hex }
		}));
		return true;
	},

	getValue: valueOf,
	setValue,
	getRotationValue: valueOf,
	setRotationValue: setValue,
	getRotationValues: ({ world }, thing) =>
		(world.sides(thing) ?? []).map(({ value, turned }) => ({ value, rotation: vector(turned) })),
	setRotationValues: ({ world }, thing, [values]) => {
		thing.save.RotationValues = list(values).map((side) => {
			const { value, rotation } = table(side);
			return { Value: value, Rotation: place(rotation, NONE) };
		});
		world.remakeDie(thing);
		return true;
	},
	/** Of these only a die's kind: a picture from a script isn't in the room. */
	setCustomObject: (host, thing, [how]) => {
		const { type } = table(how);
		const { save } = thing;
		if (save.Name !== 'Custom_Dice') host.missing('setCustomObject');
		else if (type !== undefined) {
			const image = isObject(save.CustomImage) ? save.CustomImage : {};
			save.CustomImage = { ...image, CustomDice: { Type: num(type, 1) } };
			host.world.remakeDie(thing);
		}
		return true;
	},
	/** What a clock's own commands do: the prelude calls it for them. */
	clock: (host, thing, [name]) => {
		if (name === 'showCurrentTime') return stepClock(host, thing, { to: 'time' });
		if (name === 'startStopwatch')
			return stepClock(host, thing, { to: 'up' }) && stepClock(host, thing, { to: 'go' });
		const running = host.world.pieceOf(thing)?.clock?.startedAt !== undefined;
		return stepClock(host, thing, { to: running ? 'pause' : 'go' });
	},
	getStateId: (_host, { save }) => {
		if (!isObject(save.States)) return -1;
		const others = Object.keys(save.States).map(Number);
		// The one it is now is the number that is missing from the others.
		let own = 1;
		while (others.includes(own)) own++;
		return own;
	},
	getStates: (_host, { save }) =>
		isObject(save.States)
			? Object.entries(save.States).map(([id, state]) => {
					const { GUID, Nickname, Description } = isObject(state) ? state : ({} as Json);
					return {
						id: Number(id),
						guid: words(GUID as LuaValue),
						name: words(Nickname as LuaValue),
						description: words(Description as LuaValue)
					};
				})
			: undefined,

	getTags: (_host, thing) => tagsOf(thing),
	hasTag: (_host, thing, [tag]) => tagged(thing, tag),
	hasAnyTag: (_host, thing) => tagsOf(thing).length > 0,
	addTag: (_host, thing, [tag]) => {
		if (!tagged(thing, tag)) thing.save.Tags = [...tagsOf(thing), words(tag)];
		return true;
	},
	removeTag: (_host, thing, [tag]) => {
		thing.save.Tags = tagsOf(thing).filter((own) => own.toLowerCase() !== tagIn(tag));
		return true;
	},
	setTags: (_host, thing, [tags]) => {
		thing.save.Tags = list(tags).map(words);
		return true;
	},
	hasMatchingTag: (host, thing, [other]) => {
		const own = tagsOf(thing);
		return tagsOf(thingIn(host, other) ?? thing).some((tag) => own.includes(tag));
	},

	getCustomObject: (_host, { save }) =>
		(isObject(save.CustomImage)
			? { image: words(save.CustomImage.ImageURL as LuaValue) }
			: {}) as Table,
	getData: (host, thing) => statesByNumber(dataOf(host, thing)),
	getJSON: (host, thing) => JSON.stringify(dataOf(host, thing)),
	getZones: (host, thing) =>
		refs(
			[...host.world.things.values()].filter(
				(zone) => zone.save.Name === 'ScriptingTrigger' && host.world.inZone(zone).includes(thing)
			)
		),

	createButton: addButton('button'),
	editButton: editButton('button'),
	removeButton: removeButton('button'),
	clearButtons: clearButtons('button'),
	getButtons: getButtons('button'),
	createInput: addButton('input'),
	editInput: editButton('input'),
	removeInput: removeButton('input'),
	clearInputs: clearButtons('input'),
	getInputs: getButtons('input'),

	call: ({ lua }, { guid }, [name, given]) => lua.call(guid, words(name), [given]),
	getVar: ({ lua }, { guid }, [name]) => lua.get(guid, words(name)),
	setVar: ({ lua }, { guid }, [name, value]) => {
		lua.set(guid, words(name), value);
		return true;
	},
	getTable: ({ lua }, { guid }, [name]) => lua.get(guid, words(name)),
	setTable: ({ lua }, { guid }, [name, value]) => {
		lua.set(guid, words(name), value);
		return true;
	},

	// Only for show, or about pieces falling on each other, which none do here.
	...Object.fromEntries(
		[
			...['highlightOn', 'highlightOff', 'addForce', 'addTorque', 'setVelocity'],
			...['setAngularVelocity', 'resetPhysics', 'registerCollisions', 'unregisterCollisions'],
			...['setVectorLines', 'setDecals', 'addDecal', 'addAttachment', 'removeAttachment'],
			...['drop', 'setSnapPoints', 'addContextMenuItem', 'clearContextMenu', 'jointTo']
		].map((name) => [name, yes])
	),
	...Object.fromEntries(
		['getVectorLines', 'getDecals', 'getAttachments', 'getJoints'].map((name) => [name, empty])
	),
	getVelocity: () => vector(NONE),
	getAngularVelocity: () => vector(NONE)
};

/** Read from a thing without calling anything. */
export const READ: Record<string, ThingCommand> = {
	type: typeOf,
	tag: typeOf,
	name: (_host, { save }) => words(save.Name as LuaValue),
	locked: (_host, { save }) => save.Locked === true,
	interactable: (_host, { save }) => save.interactable !== false,
	resting: (host, thing) => !host.isRolling(thing),
	loading_custom: no,
	spawning: no,
	is_face_down: (_host, { turned }) => liesDown(turned),
	held_by_color: () => undefined,
	value: valueOf,
	is_clock: ({ world }, thing) => !!world.pieceOf(thing)?.clock,
	clock_paused: ({ world }, thing) => {
		const clock = world.pieceOf(thing)?.clock;
		return !!clock && clock.mode !== 'time' && clock.startedAt === undefined;
	},
	script_code: field('LuaScript'),
	script_state: field('LuaScriptState'),
	memo: field('Memo'),
	remainder: (host, thing) => ref(host.world.remainders.get(thing.guid))
};
export const WRITE: Record<string, (host: CommandHost, thing: Thing, value: LuaValue) => void> = {
	locked: ({ world }, thing, value) => world.lock(thing, value === true),
	interactable: ({ world }, thing, value) => {
		thing.save.interactable = value !== false;
		if (value === false) world.lock(thing, true);
	},
	script_code: (_host, { save }, value) => void (save.LuaScript = words(value)),
	script_state: (_host, { save }, value) => void (save.LuaScriptState = words(value)),
	memo: (_host, { save }, value) => void (save.Memo = words(value)),
	value: (host, thing, value) => void setValue(host, thing, [value]),
	clock_paused: (host, thing, value) =>
		void stepClock(host, thing, { to: value === true ? 'pause' : 'go' })
};

/** Commands and values the maker's guide lists that have no counterpart here. */
export const THING_MISSING = new Set([
	...['setState', 'shuffleStates', 'setInvisibleTo', 'setHiddenFrom'],
	...['attachHider', 'attachInvisibleHider', 'cut', 'split', 'spread', 'search'],
	...['dealToColorWithOffset', 'getSelectingPlayers', 'addToPlayerSelection', 'getComponent'],
	...['removeFromPlayerSelection', 'attachTo'],
	...['getComponents', 'getChildren', 'getChild', 'removeAttachments', 'destroyAttachment'],
	...['getComponentInChildren', 'getComponentsInChildren', 'getVars'],
	...['destroyAttachments', 'getFogOfWarReveal', 'setFogOfWarReveal', 'setAt', 'getBook'],
	...['AssetBundle', 'Book', 'Browser', 'RPGFigurine', 'LayoutZone']
]);
