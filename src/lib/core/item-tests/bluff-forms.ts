/**
 * The forms of the tests of a game of made-up answers (`bluff-games.ts`), as `ask-forms.ts` has
 * those of a game of questions.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { BLUFF_KIT, type BluffStepId } from './bluff-games.ts';
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';
import { canPlay, hasPoints, listsSeat, seatIs, seatSees, seesAt } from './table-check-forms.ts';

const answer = field('answer', 'text');

const STEPS = {
	allAnswer: flagStep('allAnswer'),
	answers: {
		fields: [field('seat', 'seat'), answer],
		cast: true,
		write: (v) => ({ answers: { seat: v.seat, text: v.answer ?? '' } }),
		read: ({ answers }) =>
			isObject(answers) ? { seat: answers.seat, answer: answers.text } : undefined
	},
	picks: oneField('picks', field('picks', 'seat')),
	stops: flagStep('stops'),
	nextTurn: oneField('nextTurn', field('honest', 'seat')),
	goesOn: flagStep('goesOn')
} satisfies Record<BluffStepId, EntryForm>;

const TABLE = 'bluff.table';
const SEAT = 'bluff.seat';

const CHECKS = {
	ends: seesAt(TABLE, 'outcome', field('outcome', 'choice', { of: ['caught', 'stopped', 'lost'] })),
	hasPoints: hasPoints(TABLE),
	seatWins: listsSeat('bluff.winners'),
	guessesNow: seatIs(TABLE, 'guesser'),
	isNow: seesAt(TABLE, 'phase', field('phase', 'choice', { of: ['answer', 'guess', 'done'] })),
	seesReal: seatSees(SEAT, 'real', answer),
	hasAnswered: seatSees(SEAT, 'answer', answer),
	usualTurns: {
		fields: [field('players', 'players'), field('count', 'number')],
		cast: false,
		write: (v) => ({ probe: 'bluff.turns', players: v.players, is: v.count }),
		read: ({ players, is }) => ({ players, count: is })
	},
	canPlay: canPlay('bluff.starts'),
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type BluffFormId = BluffStepId | keyof typeof CHECKS;

export const BLUFF_FORMS: FormKit = { kit: BLUFF_KIT, steps: STEPS, checks: CHECKS };

/** The screen of the turn each step is on. */
type BluffPart = 'answers' | 'guess' | 'points';
const STEP_PARTS: Record<BluffStepId, BluffPart> = {
	allAnswer: 'answers',
	answers: 'answers',
	picks: 'guess',
	stops: 'guess',
	goesOn: 'guess',
	nextTurn: 'points'
};
const TABLE_PARTS: readonly [RegExp, BluffPart][] = [
	[/^(points|added|winners|outcome|honest|source)/, 'points'],
	[/^(guesser|at|turns)/, 'guess'],
	[/^(answers|given|of|question)/, 'answers']
];

/** Where in a game of made-up answers a step or check is, as its flowchart draws it. */
export function bluffPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step as BluffStepId];
	if (entry.probe === 'bluff.starts' || entry.probe === SEAT) return 'answers';
	if (entry.probe === 'bluff.turns') return 'guess';
	if (entry.probe === 'bluff.winners') return 'points';
	return TABLE_PARTS.find(([at]) => at.test(entry.at ?? ''))?.[1];
}
