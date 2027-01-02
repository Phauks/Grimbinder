/**
 * What each command of Tabletop Simulator's scripts does here
 * (https://api.tabletopsimulator.com/): it moves, turns and shuffles our own pieces (world.ts),
 * and says things to the people in the room. One that has no counterpart does nothing, and is on
 * the list the host sees (`missing`).
 */
import { SCRIPT_PIECE } from '../../open-table/piece-colours.ts';
import { isObject, type Json } from '../save-json.ts';
import { liveItem, UNIT } from '../to-table.ts';
import {
	GLOBAL,
	isLuaFunction,
	isPlayer,
	isThing,
	NUMBERED,
	type LuaFunction,
	type LuaValue
} from './lua.ts';
import { NOTES } from './notebook.ts';
import { colorNamed, isPlace, list, num, place, table, words, type Table } from './values.ts';
import { SEAT_COLORS } from '../lying.ts';
import type { Seat, Thing } from './things.ts';
import {
	ref,
	refs,
	vector,
	FRAME,
	NONE,
	ONE,
	thingIn,
	seatIn,
	takeLast,
	after,
	tagged,
	THING,
	READ,
	WRITE,
	THING_MISSING,
	type CommandHost,
	type Command
} from './thing-commands.ts';

/* People. */

const handItems = (host: CommandHost, name: string) => refs(host.world.inHand(name));
function handArea(host: CommandHost, name: string, [which]: LuaValue[]): LuaValue {
	const hand = host.world.hands.filter(({ color }) => color === name)[num(which, 1) - 1];
	if (!hand) return undefined;
	const { at, turned, scale } = hand;
	const angle = (turned * Math.PI) / 180;
	const forward = { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
	return {
		position: vector(at),
		rotation: { x: 0, y: turned, z: 0 },
		scale: vector(scale),
		forward,
		right: { x: Math.cos(angle), y: 0, z: -Math.sin(angle) },
		up: { x: 0, y: 1, z: 0 },
		...{ pos_x: at.x, pos_y: at.y, pos_z: at.z, rot_x: 0, rot_y: turned, rot_z: 0 },
		...{ scale_x: scale.x, scale_y: scale.y, scale_z: scale.z },
		...{ trigger_forward_x: forward.x, trigger_forward_y: 0, trigger_forward_z: forward.z },
		...{ trigger_right_x: Math.cos(angle), trigger_right_y: 0, trigger_right_z: -Math.sin(angle) },
		...{ trigger_up_x: 0, trigger_up_y: 1, trigger_up_z: 0 }
	};
}
type PersonCommand = (host: CommandHost, name: string, args: LuaValue[]) => LuaValue;
const tell =
	(loud: boolean): PersonCommand =>
	(host, name, [said]) => {
		const seat = host.world.seatOf(name);
		if (seat) host.say(words(said), loud, seat);
		return !!seat;
	};
export const PERSON: Record<string, PersonCommand> = {
	broadcast: tell(true),
	print: tell(false),
	getHandObjects: handItems,
	getHandCount: (host, name) => host.world.hands.filter(({ color }) => color === name).length,
	getHandTransform: handArea,
	getPlayerHand: handArea,
	changeColor: (host, name, [to]) => host.reseat(name, words(to)),
	getSelectedObjects: () => [],
	getHoldingObjects: () => [],
	getHoverObject: () => undefined,
	getPointerPosition: (host, name) => vector(host.world.hand(name)?.at ?? NONE),
	getPointerRotation: () => 0,
	...Object.fromEntries(
		[
			...['lookAt', 'pingTable', 'setCameraMode', 'attachCameraToObject', 'clearSelectedObjects'],
			...['promote', 'mute', 'blind', 'setUITheme', 'showInfoDialog']
		].map((name) => [name, () => true])
	)
};
const PERSON_READ: Record<string, (seat: Seat | undefined, name: string) => LuaValue> = {
	color: (_seat, name) => name,
	steam_name: (seat) => seat?.name,
	steam_id: (seat) => seat?.member,
	seated: (seat) => !!seat,
	host: (seat) => !!seat?.host,
	admin: (seat) => !!seat?.host,
	promoted: (seat) => !!seat?.host,
	team: () => 'None',
	blindfolded: () => false,
	lift_height: () => 0.03
};

/* Everything else. */

const everything = (host: CommandHost) =>
	refs(
		[...host.world.things.values()].filter(
			(thing) => thing.save.Name !== 'HandTrigger' && !host.world.isTable(thing)
		)
	);
const sayAll =
	(loud: boolean): Command =>
	(host, [said]) => {
		host.say(words(said), loud);
		return true;
	};
const sayTo =
	(loud: boolean): Command =>
	(host, [said, to]) => {
		const seat = seatIn(host, to);
		if (seat) host.say(words(said), loud, seat);
		return !!seat;
	};
const people = (host: CommandHost): LuaValue =>
	host.world.seats.map(({ color: name }) => ({ player: name }));

/** A value as JSON, with a number's own key written as the word it is there. */
function plain(value: LuaValue): unknown {
	if (typeof value !== 'object') return value;
	if (Array.isArray(value)) return value.map((item) => plain(item) ?? null);
	if (isLuaFunction(value) || isPlayer(value)) return undefined;
	if (isThing(value)) return value.guid;
	return Object.fromEntries(
		Object.entries(value).map(([key, item]) => [
			key.startsWith(NUMBERED) ? key.slice(1) : key,
			plain(item)
		])
	);
}
function fromJson(value: unknown): LuaValue {
	if (value === null) return undefined;
	if (Array.isArray(value)) return value.map(fromJson);
	if (typeof value === 'object')
		return Object.fromEntries(
			Object.entries(value as object).map(([key, item]) => [key, fromJson(item)])
		);
	return value as LuaValue;
}

function spawn(host: CommandHost, [given]: LuaValue[]): LuaValue {
	const { world } = host;
	const how = table(given);
	const kind = words(how.type) || 'BlockSquare';
	const at = place(how.position, { x: 0, y: 1, z: 0 });
	const unseen = /Trigger$|^3DText$/.test(kind);
	const face = { colour: SCRIPT_PIECE };
	const size = 1.8 * UNIT;
	const save: Json = { Name: kind, Nickname: '', ColorDiffuse: { r: 1, g: 1, b: 1 } };
	const live = liveItem(save);
	const thing = world.add(
		save,
		unseen
			? undefined
			: live
				? { ...live, turn: 0 }
				: {
						shape: 'token',
						square: true,
						turn: 0,
						size: { width: size, height: size },
						pile: [{ front: face, back: face }]
					}
	);
	world.move(thing, at);
	world.turn(thing, place(how.rotation, { x: 0, y: 180, z: 0 }));
	if (isPlace(how.scale)) world.resize(thing, place(how.scale, ONE));
	after(host, how.callback_function ?? how.callback, how.callback_owner, [ref(thing)]);
	return ref(thing);
}

/** What is written about an object in a file, put on the table as one of ours. */
function spawnSaved(host: CommandHost, save: LuaValue, how: Table): LuaValue {
	const { world } = host;
	if (!isObject(save)) return undefined;
	const thing = world.addSaved(plain(save) as Json);
	if (how.position !== undefined) world.move(thing, place(how.position, thing.at));
	if (how.rotation !== undefined) world.turn(thing, place(how.rotation, thing.turned));
	if (isPlace(how.scale)) world.resize(thing, place(how.scale, thing.scale));
	host.started(thing);
	after(host, how.callback_function, how.callback_owner, [ref(thing)]);
	return ref(thing);
}

/** Runs what `Wait` or `Timer` was given; its problems are the runner's to show. */
const calling = (host: CommandHost, run: LuaFunction) => () => void host.lua.run(run, []);

export const GLOBALS: Record<string, Command> = {
	spawnObjectData: (host, [how]) => spawnSaved(host, table(how).data, table(how)),
	spawnObjectJSON: (host, [how]) => {
		try {
			return spawnSaved(host, fromJson(JSON.parse(words(table(how).json))), table(how));
		} catch {
			return undefined;
		}
	},
	group: (host, [things]) =>
		refs(host.world.group(list(things).flatMap((one) => thingIn(host, one) ?? []))),
	getObjectFromGUID: (host, [guid]) => ref(host.world.things.get(words(guid))),
	getObjects: everything,
	getAllObjects: everything,
	getObjectsWithTag: (host, [tag]) =>
		refs([...host.world.things.values()].filter((thing) => tagged(thing, tag))),
	getObjectsWithAnyTags: (host, [tags]) =>
		refs(
			[...host.world.things.values()].filter((thing) =>
				list(tags).some((tag) => tagged(thing, tag))
			)
		),
	getObjectsWithAllTags: (host, [tags]) =>
		refs(
			[...host.world.things.values()].filter((thing) =>
				list(tags).every((tag) => tagged(thing, tag))
			)
		),
	destroyObject: (host, [other]) => {
		const thing = thingIn(host, other);
		return !!thing && THING.destruct(host, thing, []);
	},
	spawnObject: spawn,
	printToAll: sayAll(false),
	broadcastToAll: sayAll(true),
	printToColor: sayTo(false),
	broadcastToColor: sayTo(true),
	print: (host, [said]) => {
		const seat = host.world.seats.find(({ host: runs }) => runs);
		if (seat) host.say(words(said), false, seat);
		return undefined;
	},
	stringColorToRGB: (_host, [name]) => colorNamed(words(name)),
	getSeatedPlayers: (host) => host.world.seats.map(({ color: name }) => name),
	getPlayerHandObjects: (host, [name]) => handItems(host, words(name)),
	...NOTES,
	addHotkey: () => true,
	clearHotkeys: () => true,
	addContextMenuItem: () => true,
	clearContextMenu: () => true,
	flipTable: () => true
};

const stopNamed = (host: CommandHost, name: LuaValue) =>
	host.stopWaiting((waiting) => waiting.name !== undefined && waiting.name === words(name));

export const GROUPED: Record<string, Command> = {
	...Object.fromEntries(Object.entries(NOTES).map(([name, run]) => [`Notes.${name}`, run])),
	'Player.getPlayers': people,
	'Player.getSpectators': () => [],
	'Player.getColors': () => [...SEAT_COLORS, 'Grey', 'Black'],
	// Every colour that can be sat at here, taken or not.
	'Player.getAvailableColors': (host) => [...host.world.colors],

	'JSON.encode': (_host, [value]) => JSON.stringify(plain(value)) ?? '',
	'JSON.encode_pretty': (_host, [value]) => JSON.stringify(plain(value), null, 2) ?? '',
	'JSON.decode': (_host, [value]) => {
		if (!words(value)) return undefined;
		return fromJson(JSON.parse(words(value)));
	},

	'Wait.time': (host, [run, seconds, times]) => {
		if (!isLuaFunction(run)) return undefined;
		const every = num(seconds, 0) * 1000;
		return host.wait({
			at: host.now + every,
			every,
			times: num(times, 1),
			run: calling(host, run)
		});
	},
	'Wait.frames': (host, [run, frames]) =>
		isLuaFunction(run)
			? host.wait({ at: host.now + num(frames, 1) * FRAME, run: calling(host, run) })
			: undefined,
	'Wait.condition': (host, [run, when, seconds, otherwise]) => {
		if (!isLuaFunction(run) || !isLuaFunction(when)) return undefined;
		return host.wait({
			run: calling(host, run),
			when: () => !!host.lua.run(when, []),
			...(seconds === undefined ? {} : { at: host.now + num(seconds, 0) * 1000 }),
			...(isLuaFunction(otherwise) ? { otherwise: calling(host, otherwise) } : {})
		});
	},
	'Wait.stop': (host, [id]) => host.stopWaiting((waiting) => waiting.id === id),
	'Wait.stopAll': (host) => host.stopWaiting(() => true),
	'Wait.collect': () => undefined,

	'Timer.create': (host, [given]) => {
		const how = table(given);
		const owner = isThing(how.function_owner) ? how.function_owner.guid : GLOBAL;
		if (host.stopWaiting(() => false)) return false;
		const every = num(how.delay, 0) * 1000;
		const times = num(how.repetitions, 1);
		host.wait({
			name: words(how.identifier),
			at: host.now + every,
			every,
			times: times === 0 ? -1 : times,
			run: () => void host.lua.call(owner, words(how.function_name), [how.parameters])
		});
		return true;
	},
	'Timer.destroy': (host, [name]) => stopNamed(host, name),

	'Tables.getTableObject': (host) => ref(host.world.table),
	'Hands.getHands': (host) =>
		refs([...host.world.things.values()].filter(({ save }) => save.Name === 'HandTrigger')),
	'Turns.getNextTurnColor': (host) => host.world.seats[0]?.color,
	'Turns.getPreviousTurnColor': (host) => host.world.seats.at(-1)?.color,
	'Physics.cast': () => [],
	'Physics.getGravity': () => vector({ x: 0, y: -9.8, z: 0 }),
	// A script here never reaches the internet, so each of these is a request that failed.
	...Object.fromEntries(
		['get', 'post', 'put', 'delete', 'head', 'custom'].map((name): [string, Command] => [
			`WebRequest.${name}`,
			(host, args) => {
				host.missing(`WebRequest.${name}`);
				const run = args.find((value) => value !== undefined && isLuaFunction(value));
				const failed = { is_error: true, is_done: true, error: 'No connection', text: '' };
				after(host, run, undefined, [failed]);
				return failed;
			}
		])
	)
};

/** Whole parts of that game with no counterpart: what is asked of them does nothing. */
const GROUPS_MISSING = [
	...['Lighting', 'Grid', 'Backgrounds', 'Tables', 'MusicPlayer', 'Time'],
	...['Info', 'Hands', 'Turns', 'Physics', 'Global', 'dynamic', 'tag']
].filter((name) => !['Global', 'dynamic', 'tag'].includes(name));

const GLOBALS_MISSING = [
	...['copy', 'paste', 'clearPixelPaint', 'clearVectorPaint'],
	...['sendExternalMessage', 'setLookingForPlayers', 'getLookingForPlayers', 'getPlayerHand']
];
const PERSON_MISSING = ['copy', 'paste', 'kick', 'setHandTransform', 'showConfirmDialog'];

export const KNOWN = {
	thing: [...Object.keys(THING), ...THING_MISSING].filter((name) => !/^[A-Z]/.test(name)),
	person: [...Object.keys(PERSON), ...PERSON_MISSING],
	global: [...Object.keys(GLOBALS), ...GLOBALS_MISSING],
	// The first of each group is there so that the group is.
	group: [
		...Object.keys(GROUPED),
		...GROUPS_MISSING.map((name) => `${name}.enabled?`),
		...['MusicPlayer.play', 'MusicPlayer.pause', 'Lighting.apply']
	]
};

/** What a script's command does and answers; `name` is as the prelude writes it. */
export function runCommand(host: CommandHost, name: string, args: LuaValue[]): LuaValue {
	const [first, second, third] = args;
	const [kind, ...rest] = name.split('.');
	const command = rest.join('.');
	if (kind === 'thing') {
		if (!isThing(first)) return undefined;
		if (first.guid === GLOBAL) return globalCommand(host, command, args);
		const thing = host.world.things.get(first.guid);
		if (command === 'get') {
			const read = words(second);
			if (thing && Object.hasOwn(READ, read)) return READ[read](host, thing, []);
			if (THING_MISSING.has(read)) host.missing(read);
			return undefined;
		}
		if (!thing) {
			// One that has gone answers nothing, as makers' own checks for it expect.
			if (command === 'isDestroyed') return true;
			if (command === 'takeObject') return takeLast(host, first.guid, args.slice(1));
			return command === 'getGUID' ? first.guid : undefined;
		}
		if (command === 'set') {
			const write = words(second);
			if (Object.hasOwn(WRITE, write)) WRITE[write](host, thing, third);
			return undefined;
		}
		if (Object.hasOwn(THING, command)) return THING[command](host, thing, args.slice(1));
		host.missing(command);
		return undefined;
	}
	if (kind === 'person') {
		const colour = isPlayer(first) ? first.player : '';
		if (command === 'get')
			return Object.hasOwn(PERSON_READ, words(second))
				? PERSON_READ[words(second)](host.world.seatOf(colour), colour)
				: undefined;
		if (command === 'set') return undefined;
		if (Object.hasOwn(PERSON, command)) return PERSON[command](host, colour, args.slice(1));
		host.missing(command);
		return undefined;
	}
	if (kind === 'UI')
		return isThing(first) ? host.screens.command(first.guid, command, args.slice(1)) : undefined;
	if (name === 'Player.at') {
		const colour = words(first);
		const known = [...SEAT_COLORS, 'Grey', 'Black'].find(
			(own) => own.toLowerCase() === colour.toLowerCase()
		);
		return known && { player: known };
	}
	if (name === 'group.get') {
		const group = words(first);
		if (group === 'Time' && second === 'time') return host.now / 1000;
		if (group === 'Time' && /delta_time$/.test(words(second))) return FRAME / 1000;
		if (group === 'Time' && second === 'frame_count') return Math.floor(host.now / FRAME);
		if (group === 'Turns' && second === 'turn_color') return host.world.seats[0]?.color ?? '';
		host.missing(`${group}.${words(second)}`);
		return undefined;
	}
	if (name === 'group.set') return undefined;
	if (Object.hasOwn(GROUPED, name)) return GROUPED[name](host, args);
	if (Object.hasOwn(GLOBALS, name)) return GLOBALS[name](host, args);
	host.missing(name);
	return undefined;
}

/** `Global` is a thing with no piece, whose script is the table's own. */
function globalCommand(host: CommandHost, command: string, args: LuaValue[]): LuaValue {
	if (['call', 'getVar', 'setVar', 'getTable', 'setTable'].includes(command))
		return THING[command](host, { guid: GLOBAL } as Thing, args.slice(1));
	if (command === 'getGUID') return GLOBAL;
	if (command === 'getObjects') return everything(host);
	if (command !== 'get' && command !== 'set') host.missing(`Global.${command}`);
	return undefined;
}
