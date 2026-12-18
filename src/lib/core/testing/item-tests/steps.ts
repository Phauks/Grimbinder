/**
 * What can happen in a test (`format.ts`): each step is one key and its value, such as
 * `{ "dies": 3 }`, and runs the `scenario` step of the same name. A seat is its place in the
 * cast (0 is the first) or the character first cast there, as `scenario` names seats.
 */
import type { Alignment } from '#lib/core/data/index.ts';
import type { Command } from '#lib/core/engine/index.ts';
import type { DeathCause } from '#lib/core/model/types.ts';
import type { Scenario, SeatRef } from '../scenario.ts';
import { withSeatIds } from './seats.ts';

interface StepSpec {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Scenario, value: unknown): Scenario;
}

const SEAT = 'a seat: its place in the cast (0 is the first) or a character in the cast';

function seatProblem(value: unknown, seats: number): string | undefined {
	if (Number.isInteger(value) && (value as number) >= 0 && (value as number) < seats) return;
	if (typeof value === 'string' && value !== '') return;
	return SEAT;
}

function seatList(value: unknown, seats: number, length: number): string | undefined {
	if (!Array.isArray(value) || value.length !== length) return `a list of ${length} seats`;
	return value.map((v) => seatProblem(v, seats)).find(Boolean);
}

function flag(value: unknown): string | undefined {
	return value === true ? undefined : 'true';
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? undefined : 'an id';
}

export const STEPS = {
	dies: {
		about: 'The seat dies; [seat, cause] names the cause (a death cause or the killing character).',
		check: (value, seats) =>
			Array.isArray(value)
				? value.length === 2 && !seatProblem(value[0], seats) && !text(value[1])
					? undefined
					: '[seat, cause]'
				: seatProblem(value, seats),
		run: (at, value) =>
			Array.isArray(value)
				? at.dies(value[0] as SeatRef, value[1] as DeathCause)
				: at.dies(value as SeatRef)
	},
	drunk: {
		about: "The Drunk's Is The Drunk reminder goes on the seat.",
		check: seatProblem,
		run: (at, seat) => at.drunk(seat as SeatRef)
	},
	poisoned: {
		about: "The Poisoner's Poisoned reminder goes on the seat.",
		check: seatProblem,
		run: (at, seat) => at.poisoned(seat as SeatRef)
	},
	reminder: {
		about: "[seat, character, label]: the character's reminder goes on the seat.",
		check: (value, seats) =>
			Array.isArray(value) &&
			value.length === 3 &&
			!seatProblem(value[0], seats) &&
			!text(value[1]) &&
			!text(value[2])
				? undefined
				: '[seat, character id, reminder label]',
		run: (at, value) => {
			const [seat, characterId, label] = value as [SeatRef, string, string];
			return at.reminder(seat, characterId, label);
		}
	},
	becomes: {
		about: '[seat, character] or [seat, character, alignment]: the seat changes character.',
		check: (value, seats) =>
			Array.isArray(value) &&
			(value.length === 2 || value.length === 3) &&
			!seatProblem(value[0], seats) &&
			!text(value[1]) &&
			(value.length === 2 || value[2] === 'good' || value[2] === 'evil')
				? undefined
				: '[seat, character id] or [seat, character id, good or evil]',
		run: (at, value) => {
			const [seat, characterId, alignment] = value as [SeatRef, string, Alignment?];
			return at.becomes(seat, characterId, alignment);
		}
	},
	moves: {
		about: "[character, label, seat]: the character's latest such reminder moves to the seat.",
		check: (value, seats) =>
			Array.isArray(value) &&
			value.length === 3 &&
			!text(value[0]) &&
			!text(value[1]) &&
			!seatProblem(value[2], seats)
				? undefined
				: '[character id, reminder label, seat]',
		run: (at, value) => {
			const [characterId, label, seat] = value as [string, string, SeatRef];
			return at.moves(characterId, label, seat);
		}
	},
	rule: {
		about: 'A rule character (Fabled, Loric) comes into play.',
		check: text,
		run: (at, id) => at.rule(id as string)
	},
	nominate: {
		about: '[nominator, nominee]: a nomination is logged.',
		check: (value, seats) => seatList(value, seats, 2),
		run: (at, value) => {
			const [by, nominee] = value as [SeatRef, SeatRef];
			return at.nominate(by, nominee);
		}
	},
	nomineeChose: {
		about: 'The latest nominee chose this seat (the Big Wig).',
		check: seatProblem,
		run: (at, seat) => at.nomineeChose(seat as SeatRef)
	},
	votes: {
		about: "The seats that voted on today's latest nomination, recorded.",
		check: (value, seats) =>
			Array.isArray(value)
				? value.map((v) => seatProblem(v, seats)).find(Boolean)
				: 'a list of seats',
		run: (at, value) =>
			at.do({
				type: 'RecordVotes',
				entryId: withSeatIds('#nomination', at) as string,
				voters: (value as SeatRef[]).map((v) => at.seat(v))
			})
	},
	execute: {
		about: 'The seat is executed.',
		check: seatProblem,
		run: (at, seat) => at.execute(seat as SeatRef)
	},
	dusk: {
		about: 'The day ends and the night begins.',
		check: flag,
		run: (at) => at.dusk()
	},
	newDay: {
		about: 'A new day begins (Dawn).',
		check: flag,
		run: (at) => at.newDay()
	},
	do: {
		about:
			'Any engine command, as the engine takes it, with seats as "@2" or "@imp" and what the game made as "#nomination", "#entry" or "#reminder/<character>/<label>"; a refused command fails the test.',
		check: (value) =>
			typeof value === 'object' &&
			value !== null &&
			!Array.isArray(value) &&
			typeof (value as { type?: unknown }).type === 'string'
				? undefined
				: 'an engine command: { "type": ..., ... }',
		run: (at, value) => at.do(withSeatIds(value, at) as Command)
	}
} satisfies Record<string, StepSpec>;

export type StepId = keyof typeof STEPS;
