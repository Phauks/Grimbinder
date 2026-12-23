/**
 * The forms of the tests of a game of questions (`ask-games.ts`), beside a board game's
 * (`entry-forms.ts`): what can happen in a round and what a check asks, in plain words, with
 * `probe` for any other question. Every step has a form, so the Game designer writes whatever a
 * tests file can hold.
 */
import { ANSWERS, ASK_KIT, type AskStepId } from './ask-games.ts';
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';
import { dealsRole, listsSeat, seatIs, seatSees, seesAt } from './table-check-forms.ts';

const STEPS = {
	answerer: oneField('answerer', field('answerer', 'seat')),
	looked: flagStep('looked'),
	answers: oneField('answers', field('answers', 'choices', { of: ANSWERS })),
	left: oneField('left', field('left', 'number')),
	found: {
		// None where the game doesn't ask who found it.
		fields: [field('found', 'seat', { optional: true })],
		cast: true,
		write: (v) => ({ found: v.found ?? true }),
		read: ({ found }) => (found === true ? {} : { found })
	},
	timeUp: flagStep('timeUp'),
	judged: oneField('judged', field('judged', 'yesNoAt', { blank: true })),
	votes: oneField('votes', field('votes', 'pointsAt', { blank: true })),
	decides: oneField('decides', field('decides', 'seat')),
	nextRound: flagStep('nextRound')
} satisfies Record<AskStepId, EntryForm>;

const TABLE = 'ask.table';
const CARD = 'ask.seat';

const CHECKS = {
	ends: seesAt(
		TABLE,
		'end.outcome',
		field('outcome', 'choice', { of: ['named', 'missed', 'lost'] })
	),
	sideWins: seesAt(TABLE, 'end.winner', field('team', 'team')),
	seatWins: listsSeat('ask.winners'),
	isNamed: seatIs(TABLE, 'end.named'),
	isNow: seesAt(
		TABLE,
		'phase',
		field('phase', 'choice', { of: ['deal', 'ask', 'finder', 'name', 'done'] })
	),
	answersNow: seatIs(TABLE, 'answerer'),
	mayName: listsSeat(TABLE, 'offered'),
	seesWord: seatSees(CARD, 'card.word', field('word', 'text')),
	seesRole: seatSees(CARD, 'card.role', field('type', 'type')),
	deals: dealsRole('ask.deal'),
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type AskFormId = AskStepId | keyof typeof CHECKS;

export const ASK_FORMS: FormKit = {
	kit: ASK_KIT,
	steps: STEPS,
	checks: CHECKS,
	perSeat: {
		judged: () => false,
		// Where most name someone, so does a new player; where one role does, it doesn't.
		votes: (others) =>
			others.filter((vote) => vote !== null).length * 2 > others.length ? 0 : null
	}
};

/** The screen of the round each step is on, or the part that says how a side wins. */
type AskPart = 'cards' | 'questions' | 'found' | 'missed' | 'alignments';
/** `votes` and `nextRound` follow either way the questions end. */
const STEP_PARTS: Partial<Record<AskStepId, AskPart>> = {
	looked: 'cards',
	answerer: 'questions',
	answers: 'questions',
	left: 'questions',
	found: 'found',
	judged: 'found',
	decides: 'found',
	timeUp: 'missed'
};
const TABLE_PARTS: readonly [RegExp, AskPart][] = [
	[/^end/, 'alignments'],
	[/^finder/, 'found'],
	[/^ranOut/, 'missed'],
	[/^(answer|last|clock)/, 'questions'],
	[/^(word|seen|category)/, 'cards']
];

/**
 * Where in a game of questions a step or check is, as the part its flowchart draws it under
 * (`flow-parts.ts` has a board game's); none for one that any screen could be on.
 */
export function askPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step as AskStepId];
	if (entry.probe === 'ask.deal' || entry.probe === CARD) return 'cards';
	if (entry.probe === 'ask.winners') return 'alignments';
	return TABLE_PARTS.find(([at]) => at.test(entry.at ?? ''))?.[1];
}
