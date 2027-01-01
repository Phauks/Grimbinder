/**
 * The forms of the tests of a trick-taking card game (`trick-games.ts`), as `quick-forms.ts` has
 * those of a quick guessing game.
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
import { canPlay, hasPoints, listsSeat, seatIs, seesAt } from './table-check-forms.ts';
import { TRICK_KIT, type TrickStepId } from './trick-games.ts';

const seat = field('seat', 'seat');
const card = field('card', 'text');

const STEPS = {
	plays: oneField('plays', field('plays', 'texts')),
	deals: oneField('deals', field('deals', 'json')),
	passes: oneField('passes', field('passes', 'json')),
	taken: flagStep('taken'),
	nextRound: flagStep('nextRound'),
	roundCard: oneField('roundCard', field('roundCard', 'text')),
	powers: oneField('powers', field('powers', 'texts')),
	playsWithPower: oneField('playsWithPower', card),
	usesPower: {
		fields: [
			seat,
			field('suit', 'text', { optional: true }),
			field('on', 'seat', { optional: true }),
			field('card', 'text', { optional: true })
		],
		cast: true,
		write: ({ seat: by, suit, on, card: used }) => ({
			usesPower: {
				seat: by,
				...(suit === undefined || suit === '' ? {} : { suit }),
				...(on === undefined ? {} : { on }),
				...(used === undefined || used === '' ? {} : { card: used })
			}
		}),
		read: ({ usesPower }) => (isObject(usesPower) ? { ...usesPower } : undefined)
	},
	trades: {
		fields: [card, field('wanted', 'text')],
		cast: true,
		write: ({ card: given, wanted }) => ({ trades: { card: given, wanted } }),
		read: ({ trades }) => (isObject(trades) ? { ...trades } : undefined)
	},
	goesOn: flagStep('goesOn')
} satisfies Record<TrickStepId, EntryForm>;

const TABLE = 'trick.table';
const SEAT = 'trick.seat';

const CHECKS = {
	takes: seatIs(TABLE, 'taker'),
	hasPoints: hasPoints(TABLE),
	seatWins: listsSeat(TABLE, 'winners'),
	isTurn: listsSeat(TABLE, 'waiting'),
	mayPlay: {
		fields: [seat, card, field('can', 'boolean')],
		cast: true,
		write: (v) => ({
			probe: SEAT,
			seat: v.seat,
			at: 'may',
			includes: v.card,
			...(v.can === false ? { not: true } : {})
		}),
		read: ({ seat: of, includes, not }) => ({ seat: of, card: includes, can: not !== true })
	},
	isNow: seesAt(
		TABLE,
		'phase',
		field('phase', 'choice', {
			of: ['choose', 'pass', 'aside', 'show', 'pot', 'power', 'play', 'trick', 'round', 'done']
		})
	),
	canPlay: canPlay('trick.starts'),
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type TrickFormId = TrickStepId | keyof typeof CHECKS;

export const TRICK_FORMS: FormKit = {
	kit: TRICK_KIT,
	steps: STEPS,
	checks: CHECKS,
	perSeat: { deals: () => [], passes: () => [], powers: () => '' }
};

/** The screen of the round each step is on. */
type TrickPart = 'deal' | 'play' | 'points';
const STEP_PARTS: Record<TrickStepId, TrickPart> = {
	deals: 'deal',
	passes: 'deal',
	roundCard: 'deal',
	powers: 'deal',
	plays: 'play',
	playsWithPower: 'play',
	usesPower: 'play',
	trades: 'play',
	goesOn: 'play',
	taken: 'points',
	nextRound: 'points'
};

/** Where in a trick-taking game a step or check is, as its flowchart draws it. */
export function trickPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step as TrickStepId];
	if (entry.probe === 'trick.starts') return 'deal';
	if (entry.probe !== TABLE) return 'play';
	return /^(points|added|winners)/.test(entry.at ?? '') ? 'points' : 'play';
}
