/**
 * A table's own scripts (core/tabletop-simulator/scripts) run on the device that runs the room and
 * nowhere else. This is what that device and the room tell each other: the room sends it every
 * piece with both its sides, and it sends back what the scripts changed, which is checked here.
 */
import { canUndo, type OpenTable, type TableChange } from './acts.ts';
import { readPiece } from './loaded.ts';
import { MAX_PIECES, type Piece, type Size } from './pieces.ts';

/** `was` is the `rev` a piece had (0 for none), so a change made to an older pile is refused. */
export interface ScriptChange {
	/** A piece with no `was` is new. */
	set: { piece: Piece; was?: number }[];
	gone: { id: string; was: number }[];
}

/** What the room tells the device that runs the scripts. */
export type ScriptFeed =
	/** The whole table: at the start, and when it refused a change. `turn` counts these. */
	| { type: 'all'; turn: number; pieces: Piece[] }
	/** What someone did, by member id. */
	| { type: 'change'; by: string; set: Piece[]; gone: string[] }
	/** The room has made the scripts' own change number `n`. */
	| { type: 'done'; n: number }
	/** Someone pressed a button of theirs, or wrote `text` in a box. */
	| { type: 'press'; by: string; id: string; text?: string };

/**
 * They didn't start: these people hold cards and aren't connected, so they can't be told first
 * that the device which runs the scripts is sent them.
 */
export interface ScriptsWait {
	type: 'waiting';
	names: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isRev = (value: unknown): value is number => Number.isSafeInteger(value);
const isId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value);

/** The change in this JSON, each piece checked as one from a file is; none when it isn't one. */
export function readScriptChange(raw: unknown, size: Size): ScriptChange | undefined {
	if (!isObject(raw) || !Array.isArray(raw.set) || !Array.isArray(raw.gone)) return undefined;
	const change: ScriptChange = { set: [], gone: [] };
	for (const one of raw.set.slice(0, MAX_PIECES)) {
		if (!isObject(one) || !isObject(one.piece) || !isId(one.piece.id)) return undefined;
		const { id, z, rev, holder } = one.piece;
		// A card in a hand is in no pile of the table any more.
		const piece = readPiece(
			{ ...one.piece, ...(isId(holder) ? { use: undefined } : {}) },
			size,
			id
		);
		if (!piece || !Number.isSafeInteger(z)) return undefined;
		change.set.push({
			piece: {
				...piece,
				z: z as number,
				...(isRev(rev) ? { rev } : {}),
				...(isId(holder) ? { holder } : {})
			},
			...(isRev(one.was) ? { was: one.was } : {})
		});
	}
	for (const one of raw.gone.slice(0, MAX_PIECES)) {
		if (!isObject(one) || !isId(one.id) || !isRev(one.was)) return undefined;
		change.gone.push({ id: one.id, was: one.was });
	}
	return change;
}

/**
 * What the scripts' change does to the table; none when a piece of it has changed since, or is
 * in a hand that isn't here. What people did to those pieces before can't be undone any more.
 */
export function scriptChange(
	table: OpenTable,
	{ set, gone }: ScriptChange,
	people: ReadonlySet<string>
): TableChange | undefined {
	const asItWas = (id: string, was: number | undefined) => {
		const piece = table.pieces.get(id);
		return piece ? (piece.rev ?? 0) === was : was === undefined;
	};
	if (!set.every(({ piece, was }) => asItWas(piece.id, was))) return undefined;
	if (!gone.every(({ id, was }) => asItWas(id, was))) return undefined;
	const added = set.filter(({ was }) => was === undefined).length;
	if (table.pieces.size + added - gone.length > MAX_PIECES) return undefined;
	if (set.some(({ piece: { holder } }) => holder !== undefined && !people.has(holder)))
		return undefined;
	const touched = new Set([...set.map(({ piece }) => piece.id), ...gone.map(({ id }) => id)]);
	const final = table.log.filter(
		(line) =>
			canUndo(line) &&
			(line.before.some(({ id }) => touched.has(id)) || line.added.some((id) => touched.has(id)))
	);
	return {
		set: set.map(({ piece }) => piece),
		gone: gone.map(({ id }) => id),
		...(final.length ? { final: final.map(({ id }) => id) } : {})
	};
}
