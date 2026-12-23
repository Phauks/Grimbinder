/**
 * The forms of the tests of a quick guessing game (`quick-games.ts`), as `ask-forms.ts` has
 * those of a game of questions.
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
import { QUICK_KIT, type QuickStepId } from './quick-games.ts';
import { canPlay, hasPoints, listsSeat, seatIs, seatSees, seesAt } from './table-check-forms.ts';

const STEPS = {
	ready: flagStep('ready'),
	got: flagStep('got'),
	passes: flagStep('passes'),
	timeUp: flagStep('timeUp'),
	marks: {
		// The first word is 0 in the file, and 1 to whoever writes the test.
		fields: [field('marks', 'number')],
		cast: true,
		write: (v) => ({ marks: Math.max(0, Number(v.marks) - 1) }),
		read: ({ marks }) => ({ marks: Number(marks) + 1 })
	},
	nextTurn: flagStep('nextTurn'),
	goesOn: flagStep('goesOn'),
	nextRound: flagStep('nextRound')
} satisfies Record<QuickStepId, EntryForm>;

const TABLE = 'quick.table';
const count = field('count', 'number');

const CHECKS = {
	hasPoints: hasPoints(TABLE),
	leads: listsSeat(TABLE, 'leaders'),
	guessesNow: seatIs(TABLE, 'turn'),
	gotWords: seesAt(TABLE, 'got', count),
	passedWords: seesAt(TABLE, 'passed', count),
	isNow: seesAt(
		TABLE,
		'phase',
		field('phase', 'choice', { of: ['ready', 'play', 'review', 'done'] })
	),
	seesWord: seatSees('quick.seat', 'word', field('word', 'text')),
	canPlay: canPlay('quick.starts'),
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type QuickFormId = QuickStepId | keyof typeof CHECKS;

export const QUICK_FORMS: FormKit = { kit: QUICK_KIT, steps: STEPS, checks: CHECKS };

const REVIEWS: readonly string[] = ['marks', 'nextTurn', 'nextRound'] satisfies QuickStepId[];

/** Where in a quick guessing game a step or check is, as its flowchart draws it. */
export function quickPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return REVIEWS.includes(entry.step) ? 'review' : 'turn';
	if (entry.probe !== TABLE) return 'turn';
	if (/^(points|added|leaders|words)/.test(entry.at ?? '')) return 'review';
	return /^(turn|got|passed|clock|category)/.test(entry.at ?? '') ? 'turn' : undefined;
}
