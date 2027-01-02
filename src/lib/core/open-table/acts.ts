/**
 * What people do at the open table (pieces.ts), as their devices send it. The room server applies
 * each act to the table it holds (play.ts), and tells the devices only what changed.
 */
import {
	DIE_SIDES,
	MAX_CLOCK_SECONDS,
	MAX_COUNT,
	type ClockStep,
	type DieSides
} from './live-parts.ts';
import {
	MAX_COPIES,
	MAX_PIECES,
	MAX_WORDS,
	onTable,
	PIECE_SHAPES,
	TABLE_SIZE,
	type Piece,
	type PieceShape,
	type Size
} from './pieces.ts';
import { readAreaShape, type HiddenArea } from './hidden-areas.ts';
import { isAreaKnown, type AreaKnown, type Known } from './known.ts';
import type { Seating } from './places.ts';

/** Where a piece taken out of a pile or a bag goes: beside it, or into the hand of who took it. */
export type TakeTo = 'table' | 'hand';

/** A die after its roll number `rolls`. */
export interface SettledDie {
	id: string;
	rolls: number;
	x: number;
	y: number;
}

/** Where a hidden area is, and how big. */
type AreaShape = Omit<HiddenArea, 'id' | 'seers' | 'known'>;

export type TableAct =
	| {
			do: 'add';
			shape: PieceShape;
			words: string;
			colour: string;
			count: number;
			/** Of a die. */
			sides?: DieSides;
			x: number;
			y: number;
	  }
	/** A deck of 52 playing cards, shuffled and face down. */
	| { do: 'add-deck'; x: number; y: number }
	/** Puts a piece down, on the pile or in the bag `onto` when it is let go over one. */
	| { do: 'move'; id: string; x: number; y: number; onto?: string }
	/** Puts down a piece from this person's hand, the same way. */
	| { do: 'play'; id: string; x: number; y: number; onto?: string; down?: true }
	/** Turns the whole pile over, so its bottom is its top. */
	| { do: 'turn-over'; id: string }
	/** A quarter turn clockwise. */
	| { do: 'rotate'; id: string }
	/** Takes the top one off a pile, or any one out of a bag, unseen. */
	| { do: 'take'; id: string; to: TakeTo }
	/** Sees everything in a pile or a bag; everyone is told that they looked. */
	| { do: 'look'; id: string }
	/** Takes the one at `at` out of what they saw, while it is still as they saw it (`rev`). */
	| { do: 'pick'; id: string; at: number; rev: number; to: TakeTo }
	| { do: 'shuffle'; id: string }
	/** One to the hand of everyone here, until there are none left. */
	| { do: 'deal'; id: string }
	/** Every hand back on the table, face down, a pile for the cards and one for the tokens. */
	| { do: 'collect'; x: number; y: number }
	/** These dice, or every one on the table; never a locked one. A Big roll leaves them in place. */
	| { do: 'roll'; ids?: string[]; big?: true }
	/** Lines dice up by their sides and their numbers, those in a dice tray in there. */
	| { do: 'sort'; ids?: string[] }
	/** Where dice came to lie after a roll, from the device of who rolled them. */
	| { do: 'settle'; dice: SettledDie[] }
	/** Turns a die to this side, counted from 0. */
	| { do: 'side'; id: string; up: number }
	/** Adds this to a counter, so two people who press it at once both count. */
	| { do: 'count'; id: string; by: number }
	| { do: 'clock'; id: string; step: ClockStep }
	| { do: 'lock'; id: string; on: boolean }
	| { do: 'remove'; id: string }
	/** Hides a part of the table from everyone but these people, by member id. */
	| ({ do: 'area-add'; people: string[] } & AreaShape)
	/** Moves one or makes it another size. */
	| ({ do: 'area-move'; id: string } & AreaShape)
	/** Lets these people see into one, and nobody else. */
	| { do: 'area-show'; id: string; people: string[] }
	/** Changes what the others are told of the pieces in one. */
	| { do: 'area-tell'; id: string; known: AreaKnown }
	/** Takes one away, so everyone sees what was in it. */
	| { do: 'area-remove'; id: string }
	/** Takes back the last thing anyone did. */
	| { do: 'undo' };

export type TableDeed =
	| Exclude<TableAct['do'], 'undo' | 'pick' | 'add-deck' | 'settle' | 'clock'>
	| ('clock-set' | 'clock-go' | 'clock-pause')
	| ('stack' | 'put-in' | 'draw' | 'unlock')
	/** Nobody's act: an imported table's scripts were let run, which see every hand, or stopped. */
	| ('scripts-on' | 'scripts-off')
	/** The table's own too: the host chose what everyone is told of each hand. */
	| `hands-${Known}`;

/** A line of the table's log, as everyone may read it. */
export interface TableLine {
	id: string;
	/** Who did it, by name, as they were called then; empty when it is the table's own line. */
	by: string;
	at: number;
	did: TableDeed;
	/** None for every hand at once. */
	shape?: PieceShape;
	/** The words on the side everyone could see; none for a piece face down, or with none on it. */
	words?: string;
	/** How many it was of, when more than one. */
	count?: number;
	/** What it reads now: the sides dice came up, or a counter's number. */
	reads?: string;
	/** The table's scripts have changed its pieces since, so it can't be undone. */
	final?: true;
}

/** A line with what it takes to undo it: the pieces as they were, and the ones it added. */
export interface TableDone extends TableLine {
	before: Piece[];
	added: string[];
	/** Who may read it, when it is of pieces the others are told nothing of. */
	only?: readonly string[];
	/** The hidden areas as they were, when it changed them. */
	hidden?: readonly HiddenArea[];
}

/** The most people an area is shown to by name. */
const MAX_SEERS = 50;

/** The lines the log keeps, so also how far back Undo goes. */
export const MAX_LOG = 40;

export interface OpenTable {
	/** What it was opened from, when it was. */
	name?: string;
	size: Size;
	/** Where people sit, on a table with places for them. */
	seating?: Seating;
	/** The parts of it that only some see into. */
	hidden?: readonly HiddenArea[];
	/** What everyone is told of each hand; `HANDS_KNOWN` when it isn't said. */
	handsKnown?: Known;
	/** Counts the changes, so a device knows when it missed one. */
	seq: number;
	pieces: ReadonlyMap<string, Piece>;
	/** The oldest first. */
	log: readonly TableDone[];
}

/** What one act changed. */
export interface TableChange {
	/** The pieces as they are now, on the table or in a hand. */
	set: Piece[];
	gone: string[];
	/** Every hidden area as they are now, when it changed them. */
	hidden?: readonly HiddenArea[];
	handsKnown?: Known;
	/** The line it wrote, and the one an undo took out or that its own takes the place of. */
	line?: TableDone;
	undone?: string;
	/** Lines that can't be undone any more. */
	final?: string[];
}

const isId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value);
const isNumber = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

/** The step in this JSON; none when it isn't one. */
function readClockStep(raw: unknown): ClockStep | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { to, seconds } = raw as Record<string, unknown>;
	if (to === 'time' || to === 'up' || to === 'go' || to === 'pause') return { to };
	if (to !== 'down' || !Number.isInteger(seconds)) return undefined;
	const length = seconds as number;
	return length >= 0 && length <= MAX_CLOCK_SECONDS ? { to, seconds: length } : undefined;
}

/** An act as a device sent it, checked for its shape; none when it isn't one. */
export function readTableAct(raw: unknown, size: Size = TABLE_SIZE): TableAct | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const act = raw as Record<string, unknown>;
	const place = isNumber(act.x) && isNumber(act.y) ? onTable(act.x, act.y, size) : undefined;
	if (act.do === 'undo') return { do: act.do };
	if (act.do === 'roll' || act.do === 'sort') {
		const big = act.do === 'roll' && act.big === true && { big: true as const };
		if (act.ids === undefined) return { do: act.do, ...big };
		const ids = Array.isArray(act.ids) && act.ids.length <= MAX_PIECES ? act.ids.filter(isId) : [];
		return ids.length ? { do: act.do, ids, ...big } : undefined;
	}
	if (act.do === 'settle') {
		if (!Array.isArray(act.dice) || act.dice.length > MAX_PIECES) return undefined;
		const dice = act.dice.flatMap((raw): SettledDie[] => {
			const { id, rolls, x, y } = (raw ?? {}) as Record<string, unknown>;
			if (!isId(id) || !isNumber(rolls) || !isNumber(x) || !isNumber(y)) return [];
			return [{ id, rolls, ...onTable(x, y, size) }];
		});
		return dice.length ? { do: 'settle', dice } : undefined;
	}
	if (act.do === 'add') {
		const { words, colour, count } = act;
		const shape = PIECE_SHAPES.find((s) => s === act.shape);
		if (!shape || typeof words !== 'string' || words.length > MAX_WORDS) return undefined;
		if (typeof colour !== 'string' || !/^#[0-9a-f]{6}$/.test(colour)) return undefined;
		if (!isNumber(count) || !Number.isInteger(count) || count < 1 || count > MAX_COPIES)
			return undefined;
		const sides = DIE_SIDES.find((n) => n === act.sides);
		if (shape === 'die' && !sides) return undefined;
		const piece = { shape, words: words.trim(), colour, count, ...(sides ? { sides } : {}) };
		return place && { do: 'add', ...piece, ...place };
	}
	if (act.do === 'add-deck' || act.do === 'collect') return place && { do: act.do, ...place };
	const people = Array.isArray(act.people)
		? act.people.slice(0, MAX_SEERS).filter(isId)
		: undefined;
	if (act.do === 'area-add') {
		const shape = readAreaShape(act, size);
		return shape && people && { do: 'area-add', ...shape, people };
	}
	if (!isId(act.id)) return undefined;
	const { id } = act;
	const onto = isId(act.onto) ? { onto: act.onto } : {};
	const to = act.to === 'hand' || act.to === 'table' ? act.to : undefined;
	switch (act.do) {
		case 'move':
			return place && { do: 'move', id, ...place, ...onto };
		case 'play':
			return (
				place && {
					do: 'play',
					id,
					...place,
					...onto,
					...(act.down === true ? { down: true as const } : {})
				}
			);
		case 'take':
			return to && { do: 'take', id, to };
		case 'pick':
			if (!to || !Number.isInteger(act.at) || !Number.isInteger(act.rev)) return undefined;
			return { do: 'pick', id, at: act.at as number, rev: act.rev as number, to };
		case 'lock':
			return typeof act.on === 'boolean' ? { do: 'lock', id, on: act.on } : undefined;
		case 'side':
			return Number.isInteger(act.up) ? { do: 'side', id, up: act.up as number } : undefined;
		case 'count': {
			const by = act.by as number;
			if (!Number.isInteger(by) || !by || Math.abs(by) > 2 * MAX_COUNT) return undefined;
			return { do: 'count', id, by };
		}
		case 'clock': {
			const step = readClockStep(act.step);
			return step && { do: 'clock', id, step };
		}
		case 'area-move': {
			const shape = readAreaShape(act, size);
			return shape && { do: 'area-move', id, ...shape };
		}
		case 'area-show':
			return people && { do: 'area-show', id, people };
		case 'area-tell':
			return isAreaKnown(act.known) ? { do: 'area-tell', id, known: act.known } : undefined;
		case 'area-remove':
		case 'turn-over':
		case 'rotate':
		case 'look':
		case 'shuffle':
		case 'deal':
		case 'remove':
			return { do: act.do, id };
	}
	return undefined;
}

/** The table with a change made to it. */
export function changedTable(table: OpenTable, change: TableChange): OpenTable {
	const pieces = new Map(table.pieces);
	for (const id of change.gone) pieces.delete(id);
	for (const piece of change.set) pieces.set(piece.id, piece);
	const kept = table.log
		.filter((line) => line.id !== change.undone)
		.map((line) =>
			change.final?.includes(line.id)
				? { ...line, final: true as const, before: [], added: [] }
				: line
		);
	const log = change.line ? [...kept, change.line].slice(-MAX_LOG) : kept;
	const { hidden = table.hidden, handsKnown = table.handsKnown } = change;
	const told = { ...(hidden ? { hidden } : {}), ...(handsKnown ? { handsKnown } : {}) };
	return { ...table, ...told, seq: table.seq + 1, pieces, log };
}

/** The line without what undoes it, which holds the hidden sides of its pieces. */
export function shownLine(line: TableDone): TableLine {
	const { id, by, at, did, shape, words, count, reads, final } = line;
	return {
		id,
		by,
		at,
		did,
		...(shape ? { shape } : {}),
		...(words ? { words } : {}),
		...(count ? { count } : {}),
		...(reads ? { reads } : {}),
		...(final ? { final } : {})
	};
}

/** Whether this member is told of it at all. */
export const mayRead = ({ only }: TableDone, member: string): boolean =>
	!only || only.includes(member);

/** Whether Undo has something to take back: a look inside leaves nothing to. */
export const canUndo = (line: TableLine): boolean => line.did !== 'look' && !line.final;
