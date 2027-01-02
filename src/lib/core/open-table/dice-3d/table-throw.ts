/**
 * The dice of the open table as they lie there and as they are thrown, worked out the same on
 * every device from what the room says: nothing about a roll's path is sent.
 */
import type { DieSides } from '../live-parts.ts';
import { insideTray, sizeOfPiece, trayUnder, type ShownPiece, type Size } from '../pieces.ts';
import { lyingTurn, restingHeight } from './solids.ts';
import { chances, throwDice, type Flight, type LyingDie } from './throw.ts';

export interface TableDie {
	id: string;
	sides: DieSides;
	up: number;
	/** How often it was rolled: one more throws it. */
	rolls: number;
	/** Its last roll was a Big one (big-roll.ts), so it was spun up close and never left its place. */
	big?: true;
	/** Its middle and its width, in the table's units, from the top left. */
	x: number;
	y: number;
	width: number;
	/** Quarter turns. */
	turn: number;
	/** The inside of the dice tray it lies in, which it is rolled around. */
	tray?: Box;
}

interface Box extends Size {
	left: number;
	top: number;
}

/** How far a die's corners are from its middle, for one that looks a unit wide. */
const REACH: Record<DieSides, number> = {
	2: 0.5,
	4: 0.62,
	6: 0.79,
	8: 0.64,
	10: 0.58,
	12: 0.55,
	20: 0.56
};
export const radiusOf = ({ sides, width }: Pick<TableDie, 'sides' | 'width'>): number =>
	width * REACH[sides];

/** How far askew a die lies, in radians: enough to look thrown, too little to be hard to read. */
const ASKEW = 0.22;

/** A number for these words, the same on every device. */
const numberOf = (words: string): number =>
	[...words].reduce(
		(sum, letter) => Math.imul(sum ^ letter.charCodeAt(0), 16_777_619),
		2_166_136_261
	);

/** The dice among these pieces, each with the tray it is in. */
export function tableDice(
	pieces: readonly ShownPiece[],
	placeOf: (piece: ShownPiece) => { x: number; y: number } = ({ x, y }) => ({ x, y })
): TableDie[] {
	const trays = pieces.map((piece) => ({ ...piece, ...placeOf(piece) }));
	return pieces.flatMap((piece) => {
		const { id, die, turn } = piece;
		if (!die) return [];
		const { x, y } = placeOf(piece);
		const under = trayUnder({ x, y }, trays);
		return [
			{
				id,
				sides: die.sides,
				up: die.up,
				rolls: die.rolls ?? 0,
				...(die.big && { big: true as const }),
				...{ x, y, turn },
				width: sizeOfPiece(piece).width,
				...(under && { tray: insideTray(under) })
			}
		];
	});
}

/** How it lies when nobody has seen it land: nearly straight, the same everywhere. */
export function lieOf(die: TableDie): LyingDie {
	const { id, sides, up, rolls, turn, x, y } = die;
	const askew = rolls && !die.big ? (chances(numberOf(`${id} ${rolls}`))() - 0.5) * 2 * ASKEW : 0;
	const radius = radiusOf(die);
	return {
		sides,
		radius,
		place: [x, -y, restingHeight(sides) * radius],
		turn: lyingTurn(sides, up, askew - (turn * Math.PI) / 2)
	};
}

export interface DieFlight extends Flight {
	id: string;
	steps: number;
}

/**
 * These dice thrown from where they lie (`now`), those in one tray together and those on the
 * table together, so that they knock into each other and into the ones lying there.
 */
export function throwTogether(
	thrown: readonly TableDie[],
	all: readonly TableDie[],
	now: (die: TableDie) => LyingDie,
	table: Size
): DieFlight[] {
	const byId = (a: TableDie, b: TableDie) => (a.id < b.id ? -1 : 1);
	const ids = new Set(thrown.map(({ id }) => id));
	const lying = all
		.filter(({ id }) => !ids.has(id))
		.sort(byId)
		.map(now);
	const groups = Map.groupBy([...thrown].sort(byId), ({ tray }) => JSON.stringify(tray));
	return [...groups.values()].flatMap((dice) => {
		const { tray } = dice[0];
		// Over the table they turn back a little before its edge, so none hangs over it.
		const edge = Math.max(...dice.map((die) => die.width)) / 2;
		const { left, top, width, height } = tray ?? {
			...{ left: edge, top: edge },
			...{ width: table.width - 2 * edge, height: table.height - 2 * edge }
		};
		const { flights, steps } = throwDice(
			dice.map((die) => ({ ...now(die), up: die.up, home: { x: die.x, y: -die.y } })),
			numberOf(dice.map(({ id, rolls }) => `${id} ${rolls}`).join()),
			{
				lying,
				walls: { left, right: left + width, bottom: -top - height, top: -top },
				flung: !!tray
			}
		);
		return flights.map((flight, i) => ({ ...flight, id: dice[i].id, steps }));
	});
}

/** All that a throw is worked out from, as it is sent to a worker. */
export interface ThrowAsk {
	thrown: readonly TableDie[];
	all: readonly TableDie[];
	/** How each of them lies now, by its id. */
	lies: ReadonlyMap<string, LyingDie>;
	table: Size;
}
export const answerThrow = ({ thrown, all, lies, table }: ThrowAsk): DieFlight[] =>
	throwTogether(thrown, all, ({ id }) => lies.get(id)!, table);

/** Where a flight ends, on the table. */
export const endOf = ({ places, steps }: DieFlight): { x: number; y: number } => ({
	x: places[steps * 3 - 3],
	y: -places[steps * 3 - 2]
});
