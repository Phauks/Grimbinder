/**
 * The table as its maker's scripts see it (commands.ts): every object of the Tabletop Simulator
 * file by its GUID, with places in that game's own units, over the pieces of the open table
 * (core/open-table) that people in the room move. What a script changes goes to the room as one
 * change (`takeChange`), and what people change comes back as things that happened (`follow`).
 *
 * An object the open table has no place for, such as a zone or a hidden block, is here all the
 * same, so a script that asks for it goes on.
 */
import { counted, rolled, type Die, type LiveParts } from '../../open-table/live-parts.ts';
import {
	canBag,
	canHold,
	cutOf,
	facesIn,
	hasBack,
	MAX_FACES,
	MAX_PILE,
	onTable,
	sizeOfPiece,
	turnsRound,
	type BagItem,
	type Piece,
	type PieceSides
} from '../../open-table/pieces.ts';
import type { ScriptChange } from '../../open-table/script-change.ts';
import { diceSides, dieOf, ownSides, readValue, sideUp, type Side } from '../dice.ts';
import {
	handsNow,
	handsOf,
	headingFrom,
	headingOf,
	liesDown,
	placeIn as place,
	quarterOf,
	SEAT_COLORS,
	seatsIn,
	transformOf as transform,
	wrap,
	type HandArea,
	type Place
} from '../lying.ts';
import { objects, type Json } from '../save-json.ts';
import { savedItem, UNIT } from '../to-table.ts';
import type { ScriptSource } from './source.ts';
import {
	countAll,
	holds,
	plainSave,
	wasShaken,
	within,
	type Happening,
	type Seat,
	type Thing
} from './things.ts';

/** How near its middle a card comes down on another to join it, in that game's units. */
const JOINS = 0.3;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

export class World {
	readonly things = new Map<string, Thing>();
	pieces = new Map<string, Piece>();
	seats: readonly Seat[] = [];
	readonly #source: ScriptSource;
	readonly #id: () => string;
	readonly random: () => number;
	/** The colours that have a hand in the file, or all of them when none does. */
	readonly colors: readonly string[];
	/** Whether the table is shown from its far side. */
	readonly #far: boolean;
	/** Every object of the file with a GUID, however deep in a bag. */
	readonly #saves = new Map<string, Json>();
	/** The GUIDs of pieces that came with none, or with one that was taken. */
	readonly #made = new Map<string, string>();
	/** The room's pieces as they are once it has all that was sent, by their `rev`. */
	#there = new Map<string, number | undefined>();
	#touched = new Set<string>();
	readonly #falling = new Set<Thing>();
	/** What lies where the hand of a colour nobody plays is: face down, as there nobody sees it. */
	readonly #unheld = new Map<Thing, HandArea>();
	/** Which things are in each zone, by GUID. */
	readonly #zones = new Map<string, Set<string>>();
	/** What is left where a deck was, by the deck's GUID: its last card. */
	readonly remainders = new Map<string, Thing>();
	/** The deck a script last took down to one card, and when by the scripts' own clock. */
	ended: { guid: string; now: number } | undefined;
	/** The pile made last. */
	latest: Thing | undefined;

	/** The table everything lies on, once a script asked for it: no piece, and no object of the file. */
	#table: Thing | undefined;

	constructor(source: ScriptSource, id: () => string, random: () => number) {
		this.#source = source;
		this.#id = id;
		this.random = random;
		const all = objects(source.json.ObjectStates);
		for (const save of all) this.#note(save);
		for (const save of all) {
			const guid = typeof save.GUID === 'string' ? save.GUID : this.newGuid();
			if (!this.things.has(guid)) this.things.set(guid, this.#thing(guid, save));
		}
		const own = seatsIn(handsOf(source.json)).map(({ color }) => color);
		this.colors = own.length ? own : SEAT_COLORS;
		this.#far = source.far === true;
	}

	#note(save: Json): void {
		if (typeof save.GUID === 'string' && !this.#saves.has(save.GUID))
			this.#saves.set(save.GUID, save);
		for (const inside of objects(save.ContainedObjects)) this.#note(inside);
	}

	#thing(guid: string, save: Json): Thing {
		const from = transform(save);
		return {
			guid,
			save: { ...save },
			at: place(from, 'pos', 0),
			turned: place({ rotY: 180, ...from }, 'rot', 0),
			scale: place(from, 'scale', 1)
		};
	}

	newGuid(): string {
		for (;;) {
			const guid = Math.floor(this.random() * 0x1000000)
				.toString(16)
				.padStart(6, '0');
			if (!this.things.has(guid) && !this.#saves.has(guid)) return guid;
		}
	}

	get hands(): HandArea[] {
		return handsNow(this.things.values(), this.#source.json);
	}
	hand(color: string): HandArea | undefined {
		return this.hands.find((hand) => hand.color === color);
	}
	seatOf(color: string): Seat | undefined {
		return this.seats.find((seat) => seat.color.toLowerCase() === color.toLowerCase());
	}

	pieceOf(thing: Thing): Piece | undefined {
		return thing.away ?? (thing.piece === undefined ? undefined : this.pieces.get(thing.piece));
	}
	thingOf(piece: Piece): Thing | undefined {
		const guid = this.#guidOf(piece);
		return guid === undefined ? undefined : this.things.get(guid);
	}

	/** A single card goes by its own GUID, a deck or a bag by the piece's. */
	#guidOf(piece: Piece): string | undefined {
		const one = piece.shape !== 'bag' && piece.pile.length === 1;
		return (
			this.#made.get(`${piece.id}${one ? '' : ':pile'}`) ??
			(one ? (piece.pile[0].guid ?? piece.guid) : piece.guid)
		);
	}

	/** Makes the piece the thing it is; returns that when it wasn't on the table before. */
	#adopt(piece: Piece): Thing | undefined {
		const one = piece.shape !== 'bag' && piece.pile.length === 1;
		let guid = this.#guidOf(piece);
		const there = guid === undefined ? undefined : this.things.get(guid);
		// A copy, from a bag that never runs out, can't go by a name that is in use.
		if (guid === undefined || (there?.piece !== undefined && there.piece !== piece.id)) {
			const like = guid;
			guid = this.newGuid();
			this.#made.set(`${piece.id}${one ? '' : ':pile'}`, guid);
			const save = (like !== undefined && this.#saves.get(like)) || plainSave(piece);
			this.things.set(guid, this.#thing(guid, { ...save, GUID: guid }));
		} else if (!there)
			this.things.set(
				guid,
				this.#thing(guid, this.#saves.get(guid) ?? { ...plainSave(piece), GUID: guid })
			);
		const thing = this.things.get(guid)!;
		const fresh = thing.piece === undefined;
		thing.piece = piece.id;
		delete thing.away;
		return fresh ? thing : undefined;
	}

	/** Its place on the table there, from its place on ours. */
	#placeOf(piece: Piece): { x: number; z: number } {
		const { origin } = this.#source;
		const unit = this.#far ? -UNIT : UNIT;
		return { x: (piece.x - origin.x) / unit, z: (origin.y - piece.y) / unit };
	}
	onOurs({ x, z }: { x: number; z: number }): { x: number; y: number } {
		const { origin, size } = this.#source;
		const unit = this.#far ? -UNIT : UNIT;
		return onTable(origin.x + x * unit, origin.y - z * unit, size);
	}
	/** How far round it is turned as our table shows it, in degrees. */
	shownTurn(thing: Thing): number {
		const piece = this.pieceOf(thing);
		return piece ? piece.turn * 90 : headingOf(thing.turned) - headingFrom(0, this.#far);
	}

	/** Takes over how a piece lies, where that isn't how the thing has it already. */
	#settle(thing: Thing, piece: Piece): void {
		if (piece.holder !== undefined) {
			const hand = this.hand(this.seats.find((s) => s.member === piece.holder)?.color ?? '');
			if (hand) thing.at = { ...hand.at };
		} else {
			const shown = this.onOurs(thing.at);
			if (shown.x !== piece.x || shown.y !== piece.y)
				thing.at = { ...this.#placeOf(piece), y: Math.max(thing.at.y, 1) };
		}
		if (piece.die) {
			// It lies with the same side up as here, however it came to.
			const sides = this.sides(thing);
			if (sides && sideUp(sides, thing.turned) !== piece.die.up)
				thing.turned = { ...sides[piece.die.up].turned };
			return;
		}
		const heading = headingOf(thing.turned);
		const same = quarterOf(heading, this.#far) === piece.turn || !turnsRound(piece.shape);
		if (!same || liesDown(thing.turned) !== !!piece.down)
			thing.turned = {
				x: 0,
				y: same ? heading : headingFrom(piece.turn, this.#far),
				z: piece.down ? 180 : 0
			};
	}

	/** Starts again from the room's own pieces: at first, and when it refused a change. */
	reset(pieces: readonly Piece[]): Happening[] {
		const gone = [...this.pieces.keys()].filter((id) => !pieces.some((piece) => piece.id === id));
		this.#touched.clear();
		this.#there = new Map(pieces.map((piece) => [piece.id, piece.rev]));
		return this.#apply(pieces, gone, undefined);
	}

	/** A change someone made at the table. */
	follow(set: readonly Piece[], gone: readonly string[], by: string | undefined): Happening[] {
		for (const piece of set) this.#there.set(piece.id, piece.rev);
		for (const id of gone) this.#there.delete(id);
		return this.#apply(set, gone, by);
	}

	#apply(set: readonly Piece[], gone: readonly string[], by: string | undefined): Happening[] {
		const out: Happening[] = [];
		const left: Thing[] = [];
		for (const id of gone) {
			const piece = this.pieces.get(id);
			const thing = piece && this.thingOf(piece);
			this.pieces.delete(id);
			if (!thing) continue;
			delete thing.piece;
			left.push(thing);
		}
		const color = this.seats.find((seat) => seat.member === by)?.color ?? 'White';
		// What came out of a pile is a new piece; what it came out of is in the same change.
		const from = set.find((piece) => {
			const was = this.pieces.get(piece.id);
			return was && was.pile.length + (was.inside?.length ?? 0) > countAll(piece);
		});
		for (const piece of set) {
			const was = this.pieces.get(piece.id);
			const before = was && this.thingOf(was);
			this.pieces.set(piece.id, piece);
			// A pile that is down to one card is that card now, and the deck is no more.
			if (before && this.#guidOf(piece) !== before.guid) {
				delete before.piece;
				left.push(before);
			}
			const fresh = this.#adopt(piece);
			const thing = this.thingOf(piece)!;
			const then = { at: thing.at, turned: thing.turned };
			this.#settle(thing, piece);
			if (fresh && !left.includes(fresh)) {
				const container = from && from.id !== piece.id && this.thingOf(from);
				if (container) out.push({ what: 'leave', container, thing });
				else out.push({ what: 'spawn', thing });
			}
			const shaken = !!was && wasShaken(was, piece);
			if (shaken && by !== undefined) out.push({ what: 'shake', thing, by: color });
			if (then.turned !== thing.turned && by !== undefined && !fresh && !shaken)
				out.push({ what: 'turn', thing, by: color });
			if ((then.at !== thing.at || fresh) && by !== undefined)
				out.push({ what: 'move', thing, by: color });
		}
		for (const thing of left) {
			if (thing.piece !== undefined) continue;
			const into = set.find((piece) => holds(piece, thing.guid));
			const container = into && this.thingOf(into);
			if (container) out.push({ what: 'enter', container, thing });
			else out.push({ what: 'destroy', thing });
		}
		return out;
	}

	/** It is no more, now that the scripts have heard so. */
	forget(thing: Thing): void {
		if (this.things.get(thing.guid) === thing) this.things.delete(thing.guid);
	}

	/** The table itself, which scripts put buttons on. It isn't turned to the players, as pieces are. */
	get table(): Thing {
		const { Table } = this.#source.json;
		this.#table ??= this.#thing(this.newGuid(), { Name: Table, Transform: { rotY: 0 } });
		this.things.set(this.#table.guid, this.#table);
		return this.#table;
	}
	isTable = (thing: Thing): boolean => thing === this.#table;

	/** Every zone's things that came in or went out since the last look. */
	zoneChanges(): Happening[] {
		const out: Happening[] = [];
		for (const zone of this.things.values()) {
			if (zone.save.Name !== 'ScriptingTrigger') continue;
			const before = this.#zones.get(zone.guid) ?? new Set();
			const now = this.inZone(zone);
			for (const thing of now)
				if (!before.has(thing.guid)) out.push({ what: 'zone-in', zone, thing });
			for (const guid of before) {
				const thing = this.things.get(guid);
				if (thing && !now.includes(thing)) out.push({ what: 'zone-out', zone, thing });
			}
			this.#zones.set(zone.guid, new Set(now.map(({ guid }) => guid)));
		}
		return out;
	}

	inZone(zone: Thing): Thing[] {
		const area = { at: zone.at, turned: zone.turned.y, scale: zone.scale };
		return [...this.things.values()].filter((thing) => {
			const piece = this.pieceOf(thing);
			return piece && !thing.away && piece.holder === undefined && within(thing.at, area);
		});
	}

	inHand(color: string): Thing[] {
		const member = this.seatOf(color)?.member;
		if (member === undefined) {
			const hand = this.hand(color);
			if (!hand) return [];
			const { x, z } = { x: Math.cos(rad(hand.turned)), z: -Math.sin(rad(hand.turned)) };
			return [...this.#unheld]
				.flatMap(([thing, { color: own }]) =>
					own === color && this.things.get(thing.guid) === thing ? [thing] : []
				)
				.toSorted((a, b) => (a.at.x - b.at.x) * x + (a.at.z - b.at.z) * z);
		}
		return [...this.pieces.values()]
			.filter((piece) => piece.holder === member)
			.toSorted((a, b) => a.z - b.z)
			.flatMap((piece) => this.thingOf(piece) ?? []);
	}

	/** How far it reaches across the table, in that game's units. */
	reach(thing: Thing): { x: number; z: number } {
		const piece = this.pieceOf(thing);
		if (!piece) return { x: thing.scale.x, z: thing.scale.z };
		const { width, height } = sizeOfPiece(piece);
		const [x, z] = piece.turn % 2 ? [height, width] : [width, height];
		return { x: x / UNIT, z: z / UNIT };
	}

	/* What a script does. */

	#top(): number {
		return Math.max(0, ...[...this.pieces.values()].map((piece) => piece.z)) + 1;
	}

	/** Keeps a changed piece; one whose pile or bag changed gets a new `rev`. */
	#put(piece: Piece, contents = false): void {
		this.#touched.add(piece.id);
		this.pieces.set(piece.id, contents ? { ...piece, rev: this.#newRev() } : piece);
	}
	#newRev(): number {
		return 1 + Math.floor(this.random() * 2 ** 40);
	}
	#drop(id: string): void {
		this.#touched.add(id);
		this.pieces.delete(id);
	}

	/** The hand a place is in. One nobody holds goes on for as long as cards lie against each other. */
	#handAt(thing: Thing, at: Place): HandArea | undefined {
		const into = this.hands.find((hand) => within(at, hand));
		if (into) return into;
		const beside = [...this.#unheld.keys()].find(
			(other) =>
				other !== thing &&
				Math.abs(other.at.x - at.x) < this.reach(other).x &&
				Math.abs(other.at.z - at.z) < this.reach(other).z / 2
		);
		return beside && this.#unheld.get(beside);
	}

	/** Moves it there: into someone's hand, or out of sight when that is under the table. */
	move(thing: Thing, to: Place): void {
		thing.at = to;
		const piece = this.pieceOf(thing);
		if (!piece) return;
		if (to.y < -0.5) {
			if (thing.away) return;
			this.#drop(piece.id);
			delete thing.piece;
			thing.away = piece;
			return;
		}
		const area = this.#handAt(thing, to);
		const holder =
			area && canHold(piece.shape) && piece.pile.length === 1
				? this.seatOf(area.color)?.member
				: undefined;
		const { holder: held, down, ...rest } = piece;
		const unheld =
			!!area && canHold(piece.shape) && piece.pile.length === 1 && !this.seatOf(area.color);
		const over = unheld || (this.#unheld.has(thing) ? liesDown(thing.turned) : down);
		if (unheld) this.#unheld.set(thing, area);
		else this.#unheld.delete(thing);
		// Another id on its way into a hand and out of one, so nobody can follow the card.
		const id = held === holder && !thing.away ? piece.id : this.#id();
		if (id !== piece.id && !thing.away) this.#drop(piece.id);
		delete thing.away;
		this.#keepName(piece, id);
		thing.piece = id;
		this.#put({
			...rest,
			id,
			...(over ? { down: true as const } : {}),
			...(holder === undefined ? this.onOurs(to) : { x: 0, y: 0, holder }),
			z: this.#top()
		});
		if (canBag(piece.shape) && holder === undefined && !unheld) this.#falling.add(thing);
	}

	/** What a script has put down since the last look, which may come down on a deck or in a bag. */
	takeFalling(): Thing[] {
		const falling = [...this.#falling];
		this.#falling.clear();
		return falling;
	}

	#bagUnder(thing: Thing, { x, y, holder }: Piece): Thing | undefined {
		if (thing.away || holder !== undefined || this.things.get(thing.guid) !== thing)
			return undefined;
		for (const other of this.pieces.values()) {
			if (other.shape !== 'bag') continue;
			const bag = this.thingOf(other);
			const reach = sizeOfPiece(other).width / 4;
			if (bag && bag.at.y < thing.at.y && Math.hypot(other.x - x, other.y - y) <= reach) return bag;
		}
		return undefined;
	}

	/**
	 * A card that came down on a card or a deck that lies the same way up is part of that deck, as
	 * it is once it has fallen there. What came down over a bag is in it.
	 */
	land(thing: Thing): Happening[] {
		const piece = this.pieceOf(thing);
		const bag = piece && !piece.locked && this.#bagUnder(thing, piece);
		if (bag && this.putIn(bag, thing)) return [{ what: 'enter', container: bag, thing }];
		const still = (p: Piece) => p.shape === 'card' && p.holder === undefined && !p.locked;
		if (!piece || thing.away || this.things.get(thing.guid) !== thing || !still(piece)) return [];
		const near = (a: number, b: number) => Math.abs(a - b) <= JOINS * UNIT;
		const wide = sizeOfPiece(piece).width;
		const under = [...this.pieces.values()]
			.filter(
				(other) =>
					other.id !== piece.id &&
					still(other) &&
					!!other.down === !!piece.down &&
					near(other.x, piece.x) &&
					near(other.y, piece.y) &&
					near(sizeOfPiece(other).width, wide)
			)
			.toSorted((a, b) => b.pile.length - a.pile.length || b.z - a.z)[0];
		const other = under && this.thingOf(under);
		if (!other) return [];
		// A deck goes on being that deck, whichever of the two came down.
		const [into, added] =
			under.pile.length === 1 && piece.pile.length > 1 ? [thing, other] : [other, thing];
		if (!this.putIn(into, added)) return [];
		if (this.things.get(into.guid) === into)
			return [{ what: 'enter', container: into, thing: added }];
		const container = this.latest!;
		return [
			{ what: 'spawn', thing: container },
			{ what: 'enter', container, thing: into },
			{ what: 'enter', container, thing: added }
		];
	}

	/** A piece that goes on under another id is still the thing it was. */
	#keepName(piece: Piece, id: string): void {
		for (const end of ['', ':pile']) {
			const made = this.#made.get(piece.id + end);
			if (made !== undefined) this.#made.set(id + end, made);
		}
	}

	turn(thing: Thing, to: Place): void {
		const down = liesDown(to) || this.#unheld.has(thing);
		thing.turned = { x: wrap(to.x), y: wrap(to.y), z: wrap(to.z) };
		const piece = this.pieceOf(thing);
		if (!piece) return;
		if (piece.die) {
			const sides = this.sides(thing);
			const up = sides ? sideUp(sides, to) : piece.die.up;
			if (up !== piece.die.up) this.#keep(thing, { ...piece, die: { ...piece.die, up } }, true);
			return;
		}
		const { down: was, ...rest } = piece;
		const over = down !== !!was && hasBack(piece.shape);
		const now: Piece = {
			...(over ? { ...rest, ...(down ? { down: true as const } : {}) } : piece),
			// Turned over, what was at the bottom of the pile is on top.
			...(over ? { pile: piece.pile.toReversed() } : {}),
			turn: turnsRound(piece.shape) ? quarterOf(headingOf(to), this.#far) : 0
		};
		this.#keep(thing, now, over && piece.pile.length > 1);
	}

	#keep(thing: Thing, piece: Piece, contents = false): void {
		if (thing.away) thing.away = piece;
		else this.#put(piece, contents);
	}

	resize(thing: Thing, to: Place): void {
		const [across, along] = [to.x / (thing.scale.x || 1), to.z / (thing.scale.z || 1)];
		thing.scale = to;
		const piece = this.pieceOf(thing);
		if (!piece || !(across > 0) || !(along > 0)) return;
		const { width, height } = sizeOfPiece(piece);
		const size = {
			width: Math.min(Math.max(width * across, 1), this.#source.size.width),
			height: Math.min(Math.max(height * along, 1), this.#source.size.height)
		};
		this.#keep(thing, { ...piece, size });
	}

	lock(thing: Thing, on: boolean): void {
		thing.save.Locked = on;
		const piece = this.pieceOf(thing);
		if (!piece || !!piece.locked === on) return;
		const { locked: _locked, ...rest } = piece;
		void _locked;
		this.#keep(thing, on ? { ...rest, locked: true } : rest);
	}

	/** Changes what is on its sides, such as its name or its colour. */
	repaint(thing: Thing, paint: (sides: PieceSides) => PieceSides): void {
		const piece = this.pieceOf(thing);
		if (piece) this.#keep(thing, { ...piece, pile: piece.pile.map(paint) }, true);
	}

	/* Dice, counters and clocks. */

	/** The ways it can lie that mean something, and what each means: a die's sides, or its maker's. */
	sides(thing: Thing): Side[] | undefined {
		const own = ownSides(thing.save);
		return diceSides(thing.save) ?? (own.length ? own : undefined);
	}
	/** What the side that is up means; none for a thing that has no such sides. */
	sideValue(thing: Thing): string | number | undefined {
		const sides = this.sides(thing);
		return sides?.[this.pieceOf(thing)?.die?.up ?? sideUp(sides, thing.turned)]?.value;
	}
	/** Turns it to the side that means this; false when none does. */
	showSide(thing: Thing, value: string | number): boolean {
		const sides = this.sides(thing);
		const found = sides?.find((side) => side.value === readValue(value));
		if (!found) return false;
		this.turn(thing, found.turned);
		return true;
	}
	/** Rolls a die; false for anything else. */
	roll(thing: Thing): boolean {
		const piece = this.pieceOf(thing);
		const sides = this.sides(thing);
		if (!piece?.die || !sides) return false;
		const die = rolled(piece.die, this.random);
		thing.turned = { ...sides[die.up].turned };
		this.#keep(thing, { ...piece, die }, true);
		return true;
	}
	/** Another kind of die, or other values for its sides, once its `save` says so. */
	remakeDie(thing: Thing): void {
		const piece = this.pieceOf(thing);
		const made = piece?.die && dieOf(thing.save, thing.turned);
		if (!piece?.die || !made) return;
		// Its pictures are in the room only as they were when the table was opened.
		const was = piece.die.sides === made.sides ? piece.die.faces : undefined;
		const faces = (made.faces ?? was)?.map((_face, i) => {
			const words = made.faces?.[i].words;
			const picture = was?.[i].picture;
			return { ...(words ? { words } : {}), ...(picture ? { picture } : {}) };
		});
		const { rolls } = piece.die;
		const die: Die = {
			...{ sides: made.sides, up: made.up },
			...(faces ? { faces } : {}),
			...(rolls ? { rolls } : {})
		};
		this.#keep(thing, { ...piece, die }, true);
	}
	/** Changes what a counter or a clock reads. */
	setLive(thing: Thing, to: Pick<LiveParts, 'counter' | 'clock'>): void {
		const piece = this.pieceOf(thing);
		if (!piece) return;
		const counter = to.counter === undefined ? {} : { counter: counted(to.counter) };
		this.#keep(thing, { ...piece, ...to, ...counter }, true);
	}

	remove(thing: Thing): void {
		if (thing.piece !== undefined) this.#drop(thing.piece);
		this.things.delete(thing.guid);
		this.#zones.delete(thing.guid);
	}

	/** What is in a deck or a bag, in the order a script counts it. */
	contents(thing: Thing): BagItem[] {
		const piece = this.pieceOf(thing);
		if (!piece) return [];
		if (piece.shape === 'bag') return piece.inside ?? [];
		if (piece.pile.length < 2) return [];
		const { shape } = piece;
		const down = piece.down ? { down: true as const } : {};
		// The first card is the one on top while the deck lies face down.
		return (piece.down ? piece.pile.toReversed() : piece.pile).map((sides) => ({
			shape,
			...down,
			...cutOf(piece),
			pile: [sides]
		}));
	}

	/** What the file, or a script, calls something in a deck or a bag. */
	saveOf(item: BagItem): Json {
		const guid = item.pile.length === 1 ? (item.pile[0].guid ?? item.guid) : item.guid;
		const known = guid === undefined ? undefined : this.#saves.get(guid);
		return known ?? { GUID: guid ?? '', Nickname: item.pile[0].front.words ?? '' };
	}

	/** Takes out the one at `at`, counted as `contents` does; none when there is no such one. */
	take(thing: Thing, at: number, to?: Place): Thing | undefined {
		const piece = this.pieceOf(thing);
		const item = this.contents(thing)[at];
		if (!piece || !item) return undefined;
		const id = this.#id();
		const { x, y } = this.onOurs(thing.at);
		const one: Piece = { ...item, id, x, y, z: this.#top(), turn: piece.turn };
		if (piece.shape === 'bag') {
			if (!piece.endless)
				this.#keep(thing, { ...piece, inside: piece.inside!.filter((_, i) => i !== at) }, true);
		} else {
			const place = piece.down ? piece.pile.length - 1 - at : at;
			this.#keep(thing, { ...piece, pile: piece.pile.filter((_, i) => i !== place) }, true);
			this.#lastOne(thing);
		}
		this.#put(one);
		this.#adopt(one);
		const out = this.thingOf(one)!;
		out.at = to ?? { ...thing.at, x: thing.at.x + 2.5, y: thing.at.y + 1 };
		out.turned = { x: 0, y: headingOf(thing.turned), z: one.down ? 180 : 0 };
		this.move(out, out.at);
		return out;
	}

	/** A deck down to its last card is that card, and no longer a deck. */
	#lastOne(deck: Thing): void {
		const piece = this.pieceOf(deck);
		if (!piece || piece.pile.length !== 1 || deck.away) return;
		const { at, turned } = deck;
		this.things.delete(deck.guid);
		const card = this.#adopt(piece) ?? this.thingOf(piece)!;
		Object.assign(card, { at, turned });
		this.remainders.set(deck.guid, card);
	}

	/** Puts it in the bag, or on the deck or card, under the names they have. */
	putIn(container: Thing, thing: Thing): boolean {
		const [onto, piece] = [this.pieceOf(container), this.pieceOf(thing)];
		if (!onto || !piece || onto.id === piece.id || !canBag(piece.shape)) return false;
		if (countAll(onto) + piece.pile.length > MAX_PILE) return false;
		if (facesIn(onto) + facesIn(piece) > MAX_FACES) return false;
		if (onto.shape === 'bag') {
			const item: BagItem = {
				shape: piece.shape as BagItem['shape'],
				...(piece.down ? { down: true } : {}),
				...cutOf(piece),
				...(piece.guid === undefined ? {} : { guid: piece.guid }),
				pile: piece.pile
			};
			// One that never runs out keeps giving what it had.
			if (!onto.endless || !onto.inside?.length)
				this.#keep(container, { ...onto, inside: [...(onto.inside ?? []), item] }, true);
		} else {
			if (onto.shape !== piece.shape || !canHold(piece.shape)) return false;
			const pile = !!onto.down === !!piece.down ? piece.pile : piece.pile.toReversed();
			const card = onto.pile.length === 1;
			this.#keep(container, { ...onto, pile: [...onto.pile, ...pile] }, true);
			if (card && !container.away) {
				// Two cards make a deck, with a name of its own.
				const { at, turned } = container;
				this.things.delete(container.guid);
				const both = this.pieces.get(onto.id)!;
				this.latest = this.#adopt(both) ?? this.thingOf(both)!;
				Object.assign(this.latest, { at, turned });
			}
		}
		// What a script called it since stays with it.
		this.#saves.set(thing.guid, thing.save);
		this.remove(thing);
		return true;
	}

	/** Takes out of a bag all that is in it, for good. */
	empty(bag: Thing): boolean {
		const piece = this.pieceOf(bag);
		if (piece?.shape !== 'bag') return false;
		this.#keep(bag, { ...piece, inside: [] }, true);
		return true;
	}

	/** Makes one pile of those that pile up with each other, the last on top of one face down. */
	group(things: readonly Thing[]): Thing[] {
		const made: Thing[] = [];
		for (const thing of things) {
			const at = made.findIndex((one) => this.putIn(one, thing));
			if (at < 0) made.push(thing);
			else if (!this.things.has(made[at].guid)) made[at] = this.latest!;
		}
		return made;
	}

	shuffle(thing: Thing): boolean {
		const piece = this.pieceOf(thing);
		if (!piece || (piece.pile.length < 2 && !piece.inside?.length)) return false;
		const mixed = <T>(items: readonly T[]) => {
			const out = [...items];
			for (let i = out.length - 1; i > 0; i--) {
				const j = Math.floor(this.random() * (i + 1));
				[out[i], out[j]] = [out[j], out[i]];
			}
			return out;
		};
		const inside = piece.inside && { inside: mixed(piece.inside) };
		this.#keep(thing, { ...piece, pile: mixed(piece.pile), ...inside }, true);
		return true;
	}

	/** What a file writes about an object, put where it says; it keeps its GUID when that is free. */
	addSaved(save: Json): Thing {
		const { GUID: guid } = save;
		const free = typeof guid === 'string' && /^[\w-]{1,20}$/.test(guid) && !this.things.has(guid);
		const item = savedItem(save, new Map(Object.entries(this.#source.copies ?? {})));
		for (const inside of objects(save.ContainedObjects)) this.#note(inside);
		const thing = this.add(save, item && { ...item, turn: 0 }, free ? guid : this.newGuid());
		// Its piece is told where that is.
		this.move(thing, thing.at);
		this.turn(thing, thing.turned);
		return thing;
	}

	/** A new thing with this piece, or one that is nowhere to be seen. */
	add(save: Json, piece?: Omit<Piece, 'id' | 'x' | 'y' | 'z'>, guid = this.newGuid()): Thing {
		const thing = this.#thing(guid, { ...save, GUID: guid });
		this.things.set(guid, thing);
		if (!piece) return thing;
		const id = this.#id();
		this.#made.set(id, guid);
		this.#made.set(`${id}:pile`, guid);
		thing.piece = id;
		this.#put({ ...piece, id, ...this.onOurs(thing.at), z: this.#top() });
		return thing;
	}

	/** Everything the script changed since the last time, for the room; none when nothing. */
	takeChange(): ScriptChange | undefined {
		if (!this.#touched.size) return undefined;
		const change: ScriptChange = { set: [], gone: [] };
		for (const id of this.#touched) {
			const piece = this.pieces.get(id);
			const known = this.#there.has(id);
			const was = this.#there.get(id);
			if (piece) {
				change.set.push({ piece, ...(known ? { was: was ?? 0 } : {}) });
				this.#there.set(id, piece.rev);
			} else if (known) {
				change.gone.push({ id, was: was ?? 0 });
				this.#there.delete(id);
			}
		}
		this.#touched.clear();
		return change.set.length || change.gone.length ? change : undefined;
	}
}
