/**
 * The forms of the tests of a game of places (`place-games.ts`), as `ask-forms.ts` has those of
 * a game of questions.
 */
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';
import { PLACE_KIT, type PlaceStepId } from './place-games.ts';
import { canPlay, hasPoints, listsSeat, seatIs, seatSees, seesAt } from './table-check-forms.ts';

const place = field('place', 'text');

const STEPS = {
	looked: flagStep('looked'),
	answered: oneField('answered', field('answered', 'seat')),
	accuses: {
		fields: [field('by', 'seat'), field('accused', 'seat')],
		cast: true,
		write: (v) => ({ accuses: [v.by, v.accused] }),
		read: ({ accuses }) =>
			Array.isArray(accuses)
				? { by: accuses[0] as unknown, accused: accuses[1] as unknown }
				: undefined
	},
	votes: oneField('votes', field('agree', 'yesNoAt', { blank: true })),
	names: oneField('names', place),
	timeUp: flagStep('timeUp'),
	passes: flagStep('passes'),
	nextRound: flagStep('nextRound')
} satisfies Record<PlaceStepId, EntryForm>;

const TABLE = 'place.table';
const CARD = 'place.seat';

const CHECKS = {
	ends: seesAt(
		TABLE,
		'end.outcome',
		field('outcome', 'choice', { of: ['caught', 'framed', 'named', 'missed', 'escaped'] })
	),
	seatWins: listsSeat('place.winners'),
	hasPoints: hasPoints(TABLE),
	isNow: seesAt(
		TABLE,
		'phase',
		field('phase', 'choice', { of: ['deal', 'ask', 'accuse', 'guess', 'final', 'done'] })
	),
	asksNow: seatIs(TABLE, 'asking'),
	mayAsk: listsSeat(TABLE, 'mayAsk'),
	mayAccuse: listsSeat(TABLE, 'mayAccuse'),
	seesPlace: seatSees(CARD, 'card.place', place),
	canPlay: canPlay('place.starts'),
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type PlaceFormId = PlaceStepId | keyof typeof CHECKS;

export const PLACE_FORMS: FormKit = {
	kit: PLACE_KIT,
	steps: STEPS,
	checks: CHECKS,
	// Everyone but the accused and who accused them says.
	perSeat: { votes: () => false }
};

/** The screen of the round each step is on. */
type PlacePart = 'cards' | 'questions' | 'accuse' | 'points';
const STEP_PARTS: Record<PlaceStepId, PlacePart> = {
	looked: 'cards',
	answered: 'questions',
	names: 'questions',
	timeUp: 'questions',
	accuses: 'accuse',
	votes: 'accuse',
	passes: 'accuse',
	nextRound: 'points'
};
const TABLE_PARTS: readonly [RegExp, PlacePart][] = [
	[/^(end|points|odd)/, 'points'],
	[/^(accusing|mayAccuse|finalTurn)/, 'accuse'],
	[/^(asking|mayAsk|clock)/, 'questions'],
	[/^seen/, 'cards']
];

/** Where in a game of places a step or check is, as its flowchart draws it. */
export function placePartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step as PlaceStepId];
	if (entry.probe === 'place.starts' || entry.probe === CARD) return 'cards';
	if (entry.probe === 'place.winners') return 'points';
	return TABLE_PARTS.find(([at]) => at.test(entry.at ?? ''))?.[1];
}
