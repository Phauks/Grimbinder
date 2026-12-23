/**
 * The forms of the tests of a game of two rooms (`rooms-games.ts`), as `place-forms.ts` has
 * those of a game of places. Rooms and rounds are counted from 1 in a form, as players do.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';
import { ROOMS_KIT, type RoomsStepId } from './rooms-games.ts';
import {
	canPlay,
	dealsRole,
	listsSeat,
	seatIs,
	seatRef,
	seatSees,
	seatText,
	seesAt
} from './table-check-forms.ts';

const seat = field('seat', 'seat');
const team = field('team', 'team');

/** A step of a seat and one thing more, each under its own name in the file. */
const seatAnd = (step: string, key: string, more: ReturnType<typeof field>): EntryForm => ({
	fields: [seat, more],
	cast: true,
	write: (v) => ({ [step]: { seat: v.seat, [key]: v[more.key] } }),
	read: ({ [step]: value }) =>
		isObject(value) ? { seat: value.seat, [more.key]: value[key] } : undefined
});

const STEPS = {
	inRoom1: oneField('inRoom1', field('seats', 'seats')),
	begins: flagStep('begins'),
	leads: oneField('leads', seat),
	points: seatAnd('points', 'at', field('pointsTo', 'seat')),
	timeUp: flagStep('timeUp'),
	hostages: oneField('hostages', field('seats', 'seats')),
	swaps: flagStep('swaps'),
	ends: flagStep('ends'),
	predicts: seatAnd('predicts', 'side', team)
} satisfies Record<RoomsStepId, EntryForm>;

const TABLE = 'rooms.table';
const CARD = 'rooms.seat';

/** A number the game counts from 0 and players from 1. */
const fromOne = (value: unknown) => (typeof value === 'number' ? value + 1 : undefined);
const fromZero = (value: unknown) => (typeof value === 'number' ? value - 1 : undefined);

const CHECKS = {
	sideWins: seesAt(TABLE, 'winner', team),
	seatWins: listsSeat('rooms.winners'),
	inRoom: {
		fields: [seat, field('room', 'number')],
		cast: true,
		write: (v) => ({ probe: TABLE, at: `rooms.${seatText(v.seat)}`, is: fromZero(v.room) }),
		read: ({ at, is }) => ({
			seat: seatRef(String(at).replace(/^rooms\./, '')),
			room: fromOne(is)
		})
	},
	leadsRoom1: seatIs(TABLE, 'leaders.0'),
	leadsRoom2: seatIs(TABLE, 'leaders.1'),
	isNow: seesAt(
		TABLE,
		'phase',
		field('phase', 'choice', { of: ['ready', 'round', 'pick', 'swap', 'predict', 'done'] })
	),
	isRound: {
		fields: [field('round', 'number')],
		cast: true,
		write: (v) => ({ probe: TABLE, at: 'round', is: fromZero(v.round) }),
		read: ({ is }) => ({ round: fromOne(is) })
	},
	isOnSide: seatSees(CARD, 'team', team),
	deals: dealsRole('rooms.deck'),
	canPlay: canPlay('rooms.starts'),
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type RoomsFormId = RoomsStepId | keyof typeof CHECKS;

export const ROOMS_FORMS: FormKit = { kit: ROOMS_KIT, steps: STEPS, checks: CHECKS };

/** Where the game's flowchart draws it: the deal, the rounds, or the end. */
type RoomsPart = 'cards' | 'rounds' | 'end';
const STEP_PARTS: Record<RoomsStepId, RoomsPart> = {
	inRoom1: 'cards',
	begins: 'rounds',
	leads: 'rounds',
	points: 'rounds',
	timeUp: 'rounds',
	hostages: 'rounds',
	swaps: 'rounds',
	ends: 'end',
	predicts: 'end'
};
const PROBE_PARTS: Readonly<Record<string, RoomsPart>> = {
	'rooms.starts': 'cards',
	'rooms.deck': 'cards',
	[CARD]: 'cards',
	'rooms.rounds': 'rounds',
	'rooms.hostages': 'rounds',
	'rooms.winners': 'end'
};

export function roomsPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step as RoomsStepId];
	if (entry.probe !== TABLE) return PROBE_PARTS[entry.probe];
	// Whoever won, the cards everyone shows, and who says which side did.
	return /^(winner|won|cards|predict)/.test(entry.at ?? '') ? 'end' : 'rounds';
}
