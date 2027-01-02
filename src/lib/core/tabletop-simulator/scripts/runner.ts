/**
 * Runs a table's scripts: opens each, tells them what people do at the table, keeps their timers,
 * and sends on what they change, say and put out. It knows nothing of where it runs; the sealed
 * place it does is features/open-table/script-sandbox.
 */
import { keyedChange } from '../../open-table/keyed-change.ts';
import {
	MAX_BUTTONS,
	MAX_SAID,
	type ButtonChange,
	type ScriptButton
} from '../../open-table/script-buttons.ts';
import { MAX_SCREENS, type ScreenChange, type TableScreen } from '../../open-table/screens.ts';
import { ROLL_MS } from '../../open-table/live-parts.ts';
import type { ScriptChange, ScriptFeed } from '../../open-table/script-change.ts';
import { shownButtons, type ThingButton } from './buttons.ts';
import { KNOWN, runCommand } from './commands.ts';
import { FRAME, type CommandHost, type Waiting } from './thing-commands.ts';
import { GLOBAL, isThing, Lua, type LuaValue } from './lua.ts';
import { Screens, VIEW_SCREEN, type KeptScreens } from './screens.ts';
import { words } from './values.ts';
import { text as plain } from '../save-json.ts';
import { Notebook } from './notebook.ts';
import type { ScriptSource } from './source.ts';
import { SEAT_COLORS } from '../lying.ts';
import type { Happening, Seat, Thing } from './things.ts';
import { World } from './world.ts';

/** What the room says of the table, who is at it, and that time passed. */
export type ScriptInput =
	ScriptFeed | { type: 'people'; people: ScriptPerson[] } | { type: 'tick' };

export interface ScriptPerson {
	member: string;
	name: string;
	/** The one whose device runs the room. */
	host: boolean;
	/** Which of the table's places is theirs (core/open-table/places.ts), once they have one. */
	place?: number;
}

export type ScriptOutput =
	| { type: 'change'; turn: number; n: number; change: ScriptChange }
	/** `loud` is for everyone to see at once; the rest is only in the log. */
	| { type: 'say'; words: string; loud: boolean; to?: string }
	| ({ type: 'buttons' } & ButtonChange)
	| ({ type: 'screens' } & ScreenChange)
	/** A script went wrong: which, and what Lua said. */
	| { type: 'problem'; script: string; problem: string }
	/** A command that does nothing here, told once. */
	| { type: 'missing'; name: string }
	/** What the scripts keep for the next time they start, by GUID. */
	| { type: 'saved'; saved: Record<string, string>; screens: KeptScreens };

export interface RunnerOptions {
	source: ScriptSource;
	/** What they kept the last time (`saved`). */
	saved?: Record<string, string>;
	screens?: KeptScreens;
	send: (output: ScriptOutput) => void;
	now: () => number;
	/** The time of day, in milliseconds. */
	time: () => number;
	id: () => string;
	random: () => number;
}

const MAX_WAITING = 2000;
/** How long a card takes to come down where a script puts it. */
const FALL_MS = 500;
/** Problems shown of one run; after these a script that fails each time is only in the way. */
const MAX_PROBLEMS = 50;
/**
 * The most time that passes for the scripts from one tick to the next. Makers wait a second for
 * what others do a frame at a time, so a slow device's clock waits for those, as in their game.
 */
const MAX_STEP_MS = 100;
const SAVE_EVERY_MS = 20_000;
/** A script may change a screen many times a second, and each time it is sent whole. */
const SCREENS_EVERY_MS = 200;

export class ScriptRunner implements CommandHost {
	readonly world: World;
	readonly lua: Lua;
	readonly buttons = new Map<string, ThingButton[]>();
	readonly screens: Screens;
	readonly notebook: Notebook;
	readonly #options: RunnerOptions;
	/** How long the scripts have run, and when that last went on. */
	#clock = 0;
	#ticked: number;
	readonly #missing = new Set<string>();
	readonly #saved: Record<string, string>;
	#waiting: Waiting[] = [];
	/** When each card that a script put down has landed. */
	readonly #landing = new Map<Thing, number>();
	/** When each die that was rolled can be read. */
	readonly #rolling = new Map<Thing, number>();
	#nextId = 1;
	/** Things whose scripts are to open once the command that made them is over. */
	#toStart: Thing[] = [];
	/** The scripts that are open, by the GUID of what they are on. */
	readonly #open = new Set<string>();
	#began = false;
	/** The colour a script gave someone, which stands for as long as they keep their place. */
	readonly #given = new Map<string, { place: number | undefined; color: string }>();
	#places = new Map<string, number | undefined>();
	#turn = 0;
	#sent = 0;
	/** The script's own last change to each piece that the room hasn't said it made. */
	#pending = new Map<string, number>();
	/** The buttons the room has now; none known when it started afresh. */
	#shown: ScriptButton[] | undefined;
	/** And the screens; when they were last looked at, and whether they wait to be. */
	#shownScreens: readonly TableScreen[] = [];
	#screensAt = -SCREENS_EVERY_MS;
	#screensWait = false;
	/**
	 * What each thing with buttons is called to everyone, never its GUID, which whoever has the
	 * file could look a hidden card up by. Another once its piece is another, after a shuffle say.
	 */
	readonly #names = new Map<string, { name: string; piece: string | undefined }>();
	#kept = '[{},{}]';
	#savedAt = 0;
	#problems = 0;

	constructor(options: RunnerOptions) {
		this.#options = options;
		this.#ticked = options.now();
		this.#saved = options.saved ?? {};
		this.world = new World(options.source, options.id, options.random);
		this.notebook = new Notebook(options.source.json);
		this.screens = new Screens(options.source.pictures, options.screens, (name) =>
			this.missing(name)
		);
		this.lua = new Lua((name, args) => runCommand(this, name, args), KNOWN);
	}

	get now(): number {
		return this.#clock;
	}

	get time(): number {
		return this.#options.time();
	}

	/** Whether time passing matters: something waits, or a script wants to be told. */
	get waits(): boolean {
		return (
			this.#waiting.length > 0 ||
			this.#landing.size > 0 ||
			this.#screensWait ||
			this.lua.busy ||
			this.#ticking().length > 0
		);
	}

	receive(input: ScriptInput): void {
		switch (input.type) {
			case 'people':
				this.#seat(input.people);
				break;
			case 'all': {
				this.#turn = input.turn;
				this.#shown = undefined;
				this.#shownScreens = [];
				this.#screensAt = -SCREENS_EVERY_MS;
				this.#pending.clear();
				const happened = this.world.reset(input.pieces);
				if (this.#began) this.#tell(happened);
				else this.#begin();
				break;
			}
			case 'change': {
				// The script has changed these since, and the room makes that change after this one.
				const free = (id: string) => !this.#pending.has(id);
				this.#tell(
					this.world.follow(
						input.set.filter(({ id }) => free(id)),
						input.gone.filter(free),
						input.by
					)
				);
				break;
			}
			case 'done':
				for (const [id, n] of this.#pending) if (n === input.n) this.#pending.delete(id);
				break;
			case 'press':
				this.#press(input.by, input.id, input.text);
				break;
			case 'tick':
				this.#tick();
		}
		this.#flush();
	}

	/* What the commands use (commands.ts). */

	say(said: string, loud: boolean, to?: Seat): void {
		const text = plain(said);
		if (!text) return;
		this.#options.send({
			type: 'say',
			words: text.slice(0, MAX_SAID),
			loud,
			...(to ? { to: to.member } : {})
		});
	}
	missing(name: string): void {
		if (this.#missing.has(name)) return;
		this.#missing.add(name);
		this.#options.send({ type: 'missing', name });
	}
	started(thing: Thing): void {
		this.#open.delete(thing.guid);
		this.#toStart.push(thing);
	}
	rolled(thing: Thing, by?: string): void {
		if (this.world.pieceOf(thing)?.die) this.#rolling.set(thing, this.now + ROLL_MS);
		// Told once the script that did it is over, which may be the one that hears of it.
		if (by) this.wait({ at: this.now, run: () => this.#shaken(thing, by) });
	}
	isRolling(thing: Thing): boolean {
		return (this.#rolling.get(thing) ?? 0) > this.now;
	}
	#shaken(thing: Thing, by: string): void {
		this.#everyone('onObjectRandomize', [{ guid: thing.guid }, by]);
		this.#call(thing.guid, 'onRandomize', [by]);
	}
	wait(waiting: Omit<Waiting, 'id'>): number {
		if (this.#waiting.length >= MAX_WAITING) throw new Error('Too many timers at once');
		const id = this.#nextId++;
		// Never in the frame that asked for it, or one that asks again each time would hold us here.
		const at = waiting.at === undefined ? undefined : Math.max(waiting.at, this.now + FRAME);
		this.#waiting.push({ ...waiting, at, id });
		return id;
	}
	stopWaiting(which: (waiting: Waiting) => boolean): boolean {
		const left = this.#waiting.filter((waiting) => !which(waiting));
		const stopped = left.length < this.#waiting.length;
		this.#waiting = left;
		return stopped;
	}

	/* Starting. */

	#begin(): void {
		this.#began = true;
		const { json } = this.#options.source;
		const text = typeof json.LuaScript === 'string' ? json.LuaScript : '';
		this.screens.open(GLOBAL, json);
		const all = [...this.world.things.values()];
		for (const { guid, save } of all) this.screens.open(guid, save);
		this.#openScript(GLOBAL, text, 'Global');
		for (const thing of all) this.#openOf(thing);
		// The table is ready before what is on it, whose scripts ask things of it.
		this.#load(GLOBAL);
		for (const { guid } of all) this.#load(guid);
		this.world.zoneChanges();
		this.#flush();
	}

	#openOf(thing: Thing): void {
		if (this.#open.has(thing.guid)) return;
		const text = words(thing.save.LuaScript as LuaValue);
		if (!text.trim()) return;
		this.#open.add(thing.guid);
		this.#openScript(thing.guid, text, plain(thing.save.Nickname) || thing.guid);
	}

	#openScript(owner: string, text: string, name: string): void {
		if (owner === GLOBAL) this.#open.add(GLOBAL);
		this.#guard(owner, () => this.lua.open(owner, text, name.replace(/\s+/g, ' ').slice(0, 40)));
	}

	#load(owner: string): void {
		if (!this.#open.has(owner)) return;
		const { json } = this.#options.source;
		const own = owner === GLOBAL ? json : this.world.things.get(owner)?.save;
		const kept = this.#saved[owner] ?? words(own?.LuaScriptState as LuaValue);
		for (const name of ['onLoad', 'onload']) this.#call(owner, name, [kept]);
	}

	/* What people do. */

	#seat(people: ScriptPerson[]): void {
		// A place at the table has its colour, unless a script gave its person another. Where there
		// are no places, everyone keeps the colour they have, and the device's own person gets the
		// first.
		this.#places = new Map(people.map(({ member, place }) => [member, place]));
		for (const [member, { place }] of this.#given)
			if (!this.#places.has(member) || this.#places.get(member) !== place)
				this.#given.delete(member);
		const given = new Set([...this.#given.values()].map(({ color }) => color));
		const { colors } = this.world;
		const ofPlaces = new Set(people.map(({ place }) => place !== undefined && colors[place]));
		const spare = colors.filter((color) => !given.has(color) && !ofPlaces.has(color));
		const ofPlace = (member: string, place: number) => {
			const own = this.#given.get(member)?.color;
			return own ?? (given.has(colors[place]) ? spare.shift() : colors[place]);
		};
		const had = new Map(this.world.seats.map((seat) => [seat.member, seat.color]));
		const here = new Set(people.map(({ member }) => member));
		const taken = new Set([...had].filter(([member]) => here.has(member)).map(([, c]) => c));
		const free = colors.filter((name) => !taken.has(name));
		const seats = people
			.toSorted((a, b) => Number(b.host) - Number(a.host))
			.flatMap((person): Seat[] => {
				const { place, ...who } = person;
				const color =
					place === undefined
						? (had.get(person.member) ?? free.shift())
						: ofPlace(person.member, place);
				return color ? [{ ...who, color }] : [];
			});
		const before = this.world.seats;
		this.world.seats = seats;
		if (!this.#began) return;
		for (const { color, member } of seats) {
			if (before.some((seat) => seat.member === member)) continue;
			this.#everyone('onPlayerConnect', [{ player: color }]);
			this.#everyone('onPlayerChangeColor', [color]);
		}
		for (const { color, member } of before)
			if (!seats.some((seat) => seat.member === member))
				this.#everyone('onPlayerDisconnect', [{ player: color }]);
	}

	reseat(from: string, to: string): boolean {
		const seat = this.world.seatOf(from);
		const color = SEAT_COLORS.find((own) => own.toLowerCase() === to.toLowerCase());
		if (!seat || !color || this.world.seatOf(color)) return false;
		this.world.seats = this.world.seats.map((own) => (own === seat ? { ...own, color } : own));
		this.#given.set(seat.member, { place: this.#places.get(seat.member), color });
		// Told once the script that asked is over.
		this.wait({ at: this.now, run: () => this.#everyone('onPlayerChangeColor', [color]) });
		return true;
	}

	#name(thing: Thing): string {
		const piece = this.world.pieceOf(thing)?.id;
		const known = this.#names.get(thing.guid);
		if (known && known.piece === piece) return known.name;
		const name = this.#options.id();
		this.#names.set(thing.guid, { name, piece });
		return name;
	}
	#press(by: string, id: string, text: string | undefined): void {
		const [name, kind, at] = id.split(':');
		if (kind === 'screen') return this.#pressScreen(by, name, Number(at), text ?? '');
		const guid = [...this.#names].find(([, own]) => own.name === name)?.[0] ?? '';
		const thing = this.world.things.get(guid);
		const seat = this.world.seats.find(({ member }) => member === by);
		const button = this.buttons.get(guid)?.[Number(at)];
		if (!thing || button?.kind !== kind) return;
		const { given } = button;
		const owner = isThing(given.function_owner) ? given.function_owner.guid : GLOBAL;
		const color = seat?.color ?? 'Grey';
		if (kind === 'input') {
			const typed = (text ?? '').slice(0, 200);
			button.given = { ...given, value: typed };
			this.#call(owner, words(given.input_function), [{ guid }, color, typed, false]);
		} else this.#call(owner, words(given.click_function), [{ guid }, color, false]);
	}

	#pressScreen(by: string, name: string, part: number, value: string): void {
		const on =
			name === VIEW_SCREEN ? GLOBAL : [...this.#names].find(([, own]) => own.name === name)?.[0];
		const calls = on === undefined ? [] : this.screens.pressed(on, part, value);
		const color = this.world.seats.find(({ member }) => member === by)?.color ?? 'Grey';
		// One the object's own script hasn't got is the table's.
		for (const call of calls) {
			const owner = this.#open.has(call.owner) && this.lua.has(call.owner, call.name);
			const whose = owner ? call.owner : GLOBAL;
			this.#call(whose, call.name, [{ player: color }, call.value, call.id]);
		}
		this.screens.told();
	}

	#tell(happened: Happening[]): void {
		for (const it of happened) {
			const thing = { guid: it.thing.guid };
			const own = it.thing.guid;
			switch (it.what) {
				case 'spawn':
					this.started(it.thing);
					this.#everyone('onObjectSpawn', [thing]);
					break;
				case 'destroy':
					this.#everyone('onObjectDestroy', [thing]);
					this.#call(own, 'onDestroy', []);
					this.#forget(it.thing);
					break;
				case 'move':
					this.#everyone('onObjectPickUp', [it.by, thing]);
					this.#call(own, 'onPickUp', [it.by]);
					this.#everyone('onObjectDrop', [it.by, thing]);
					for (const name of ['onDrop', 'onDropped']) this.#call(own, name, [it.by]);
					break;
				case 'shake':
					this.rolled(it.thing);
					this.#shaken(it.thing, it.by);
					break;
				case 'turn': {
					const { y, z } = it.thing.turned;
					this.#everyone('onObjectRotate', [thing, y, z, it.by, y, z]);
					break;
				}
				case 'leave':
				case 'enter': {
					const name = it.what === 'leave' ? 'Leave' : 'Enter';
					const box = { guid: it.container.guid };
					if (it.what === 'leave') this.started(it.thing);
					this.#everyone(`onObject${name}Container`, [box, thing]);
					if (it.what === 'enter') this.#forget(it.thing);
				}
			}
		}
	}

	#forget(thing: Thing): void {
		const { guid } = thing;
		this.world.forget(thing);
		this.#open.delete(guid);
		this.buttons.delete(guid);
		this.screens.forget(guid);
		this.#names.delete(guid);
		this.#rolling.delete(thing);
		this.lua.forget(guid);
	}

	/* Time. */

	#ticking = () =>
		[...this.#open].flatMap((owner) =>
			['onUpdate', 'onFixedUpdate', 'update']
				.filter((name) => this.lua.has(owner, name))
				.map((name) => ({ owner, name }))
		);

	#tick(): void {
		const time = this.#options.now();
		this.#clock += Math.min(time - this.#ticked, MAX_STEP_MS);
		this.#ticked = time;
		this.#catchUp(this.#clock);
		for (const waiting of this.#waiting.filter(({ when }) => when)) {
			// An earlier one may have stopped it.
			if (!this.#waiting.includes(waiting)) continue;
			let holds = false;
			this.#guard(GLOBAL, () => void (holds = waiting.when!()));
			const due = waiting.at !== undefined && this.now >= waiting.at;
			if (!holds && !due) continue;
			this.stopWaiting(({ id }) => id === waiting.id);
			const run = holds ? waiting.run : waiting.otherwise;
			if (run) this.#guard(GLOBAL, run);
		}
		this.#guard(GLOBAL, () => this.lua.resume());
		for (const { owner, name } of this.#ticking()) this.#call(owner, name, []);
	}

	/**
	 * Runs what is due by now in the order of its time, and each at its own time: what one starts
	 * for the next frame comes before what another put off for five, however long this tick is.
	 */
	#catchUp(now: number): void {
		for (;;) {
			const waiting = this.#waiting
				.filter(({ at, when }) => !when && at !== undefined && at <= now)
				.reduce<Waiting | undefined>((a, b) => (a && a.at! <= b.at! ? a : b), undefined);
			const landing = [...this.#landing].reduce<[Thing, number] | undefined>(
				(a, b) => (b[1] > now || (a && a[1] <= b[1]) ? a : b),
				undefined
			);
			if (waiting && (!landing || waiting.at! <= landing[1])) {
				this.#clock = waiting.at!;
				const left = (waiting.times ?? 1) - 1;
				if (left === 0) this.stopWaiting(({ id }) => id === waiting.id);
				else {
					waiting.times = left;
					waiting.at = this.#clock + Math.max(waiting.every ?? 0, FRAME);
				}
				this.#guard(GLOBAL, waiting.run);
			} else if (landing) {
				this.#clock = landing[1];
				this.#landing.delete(landing[0]);
				this.#tell(this.world.land(landing[0]));
			} else break;
			this.#fall();
		}
		this.#clock = now;
	}
	#fall(): void {
		for (const thing of this.world.takeFalling()) this.#landing.set(thing, this.now + FALL_MS);
	}

	/* Calling them, and what comes of it. */

	#everyone(name: string, args: LuaValue[]): void {
		for (const owner of [...this.#open]) this.#call(owner, name, args);
	}
	#call(owner: string, name: string, args: LuaValue[]): LuaValue {
		if (!name || !this.#open.has(owner)) return undefined;
		let answer: LuaValue;
		this.#guard(owner, () => void (answer = this.lua.call(owner, name, args)));
		return answer;
	}
	#guard(owner: string, run: () => void): void {
		try {
			run();
		} catch (error) {
			if (++this.#problems > MAX_PROBLEMS) return;
			const save = this.world.things.get(owner)?.save;
			this.#options.send({
				type: 'problem',
				script: owner === GLOBAL ? 'Global' : plain(save?.Nickname) || owner,
				problem: (error instanceof Error ? error.message : String(error)).slice(0, 300)
			});
		}
	}

	#flush(): void {
		// Opening one may bring out more, but not for ever.
		for (let round = 0; round < 20 && this.#toStart.length; round++)
			for (const thing of this.#toStart.splice(0)) {
				if (!this.world.things.has(thing.guid)) continue;
				this.screens.open(thing.guid, thing.save);
				this.#openOf(thing);
				this.#load(thing.guid);
			}
		this.#fall();
		if (!this.#began) return;
		for (const it of this.world.zoneChanges()) {
			if (it.what !== 'zone-in' && it.what !== 'zone-out') continue;
			const name = it.what === 'zone-in' ? 'Enter' : 'Leave';
			const args = [{ guid: it.zone.guid }, { guid: it.thing.guid }];
			this.#everyone(`onObject${name}ScriptingZone`, args);
			this.#everyone(`onObject${name}Zone`, args);
		}
		const change = this.world.takeChange();
		if (change) {
			const n = ++this.#sent;
			for (const { piece } of change.set) this.#pending.set(piece.id, n);
			for (const { id } of change.gone) this.#pending.set(id, n);
			this.#options.send({ type: 'change', turn: this.#turn, n, change });
		}
		const buttons = [...this.buttons]
			.flatMap(([guid, own]) => {
				const thing = this.world.things.get(guid);
				return thing ? shownButtons(this.world, thing, own, this.#name(thing)) : [];
			})
			.slice(0, MAX_BUTTONS);
		const changed = keyedChange(this.#shown, buttons);
		this.#shown = buttons;
		if (changed) this.#options.send({ type: 'buttons', ...changed });
		this.#sendScreens();
		this.#keep();
	}

	#sendScreens(): void {
		if (!this.screens.any && !this.#shownScreens.length) return;
		this.#screensWait = this.now - this.#screensAt < SCREENS_EVERY_MS;
		if (this.#screensWait) return;
		this.#screensAt = this.now;
		const far = !!this.#options.source.far;
		const screens = this.screens
			.shown(this.world, (thing) => this.#name(thing), far)
			.slice(0, MAX_SCREENS);
		const change = keyedChange(this.#shownScreens, screens);
		this.#shownScreens = screens;
		if (change) this.#options.send({ type: 'screens', ...change });
	}

	/** Asks each script what it wants kept, now and then. */
	#keep(): void {
		if (this.now - this.#savedAt < SAVE_EVERY_MS) return;
		this.#savedAt = this.now;
		const saved: Record<string, string> = {};
		for (const owner of this.#open) {
			const kept = this.#call(owner, 'onSave', []);
			const text = typeof kept === 'string' ? kept : this.#saved[owner];
			if (text) saved[owner] = text;
		}
		const screens = this.screens.changed();
		const all = JSON.stringify([saved, screens]);
		if (all === this.#kept) return;
		this.#kept = all;
		this.#options.send({ type: 'saved', saved, screens });
	}
}
