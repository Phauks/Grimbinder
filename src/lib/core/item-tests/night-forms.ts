/**
 * The forms of a one night game's tests (`one-night.ts`), beside a board game's
 * (`entry-forms.ts`): what can happen in a night of cards or of dice and what a check asks, in
 * plain words, with `probe` for any other question. Every step has a form, so the Game designer
 * writes whatever a tests file can hold.
 */
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryField,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';
import { NIGHT_KIT, type NightStepId } from './one-night.ts';

const seat = field('seat', 'seat');
const by = field('by', 'seat');

/** A move one seat makes: who, then what. */
const move = (step: NightStepId, what: EntryField): EntryForm => ({
	fields: [by, what],
	cast: true,
	write: (v) => ({ [step]: { by: v.by, [what.key]: v[what.key] } }),
	read: ({ [step]: value }) => (isObject(value) ? { ...value } : undefined)
});

const cards = field('cards', 'seats', { centre: true });

const CARD_STEPS = {
	centre: oneField('centre', field('centre', 'cards')),
	copies: move('copies', seat),
	swaps: move('swaps', cards),
	looks: move('looks', cards)
};
const DICE_STEPS = {
	dice: oneField('dice', field('rolls', 'rolls')),
	wakes: move('wakes', field('hour', 'number')),
	follows: move('follows', field('seats', 'seats')),
	peeks: move('peeks', seat)
};
const NIGHT_END = { learn: flagStep('learn'), day: flagStep('day') };
const VOTE_STEPS = {
	votedOut: oneField('votedOut', field('votedOut', 'seats')),
	votes: oneField('votes', field('votes', 'pointsAt')),
	takes: oneField('takes', seat)
};

const TABLE = 'night.table';
/** A seat as a free-form value names it, and read back from one. */
const seatText = (ref: unknown) => `@${String(ref)}`;
function seatRef(text: unknown): number | string | undefined {
	const ref = typeof text === 'string' && text.startsWith('@') ? text.slice(1) : undefined;
	return ref !== undefined && /^\d+$/.test(ref) ? Number(ref) : ref;
}
/** A check that a list of seats the table sees has one in it. */
const listsSeat = (at: string): EntryForm => ({
	fields: [seat],
	cast: true,
	write: (v) => ({ probe: TABLE, at, includes: seatText(v.seat) }),
	read: ({ includes }) => ({ seat: seatRef(includes) })
});

const WIN_CHECKS = {
	wins: {
		fields: [field('team', 'team')],
		cast: true,
		write: (v) => ({ probe: TABLE, at: 'end.result.sides', includes: v.team }),
		read: ({ includes }) => ({ team: includes })
	},
	seatWins: listsSeat('end.result.winners'),
	noWinner: {
		fields: [],
		cast: true,
		write: () => ({ probe: TABLE, at: 'end.result.winners', is: [] }),
		read: () => ({})
	}
} satisfies Record<string, EntryForm>;
const CARD_CHECKS = {
	dies: listsSeat('end.dead'),
	holds: {
		fields: [seat, field('type', 'type')],
		cast: true,
		write: (v) => ({ probe: 'night.dawn', at: seatText(v.seat), is: v.type }),
		read: ({ at, is }) => ({ seat: seatRef(at), type: is })
	},
	canDeal: {
		fields: [field('players', 'players'), field('counts', 'cardCounts')],
		cast: false,
		write: (v) => ({ probe: 'night.cards', players: v.players, cards: v.counts, is: null }),
		read: ({ players, cards: counts }) => ({ players, counts })
	}
} satisfies Record<string, EntryForm>;
const DICE_CHECKS = {
	mostVotes: listsSeat('end.most'),
	deals: {
		fields: [field('players', 'players'), field('count', 'number'), field('type', 'type')],
		cast: false,
		write: (v) => ({
			probe: 'night.deal',
			players: v.players,
			matches: { [String(v.type)]: v.count }
		}),
		read: ({ players, matches }) => {
			const [type, count] = Object.entries(isObject(matches) ? matches : {})[0] ?? [];
			return { players, type, count };
		}
	}
} satisfies Record<string, EntryForm>;

export type NightFormId =
	| NightStepId
	| keyof typeof WIN_CHECKS
	| keyof typeof CARD_CHECKS
	| keyof typeof DICE_CHECKS
	| 'probe';

/** A list with a place for each seat: what a new player's is, from the others'. */
const PER_SEAT: FormKit['perSeat'] = {
	dice: (rolls) => (Array.isArray(rolls[0]) ? [1, 1] : 1),
	votes: () => 0
};

/** A night of cards' forms, and one of dice's. */
export const CARD_FORMS: FormKit = {
	kit: NIGHT_KIT,
	steps: { ...CARD_STEPS, ...NIGHT_END, ...VOTE_STEPS } satisfies Partial<
		Record<NightStepId, EntryForm>
	>,
	checks: { ...WIN_CHECKS, ...CARD_CHECKS, probe: PROBE_FORM },
	perSeat: PER_SEAT
};
export const DICE_FORMS: FormKit = {
	kit: NIGHT_KIT,
	steps: { ...DICE_STEPS, ...NIGHT_END, ...VOTE_STEPS } satisfies Partial<
		Record<NightStepId, EntryForm>
	>,
	checks: { ...WIN_CHECKS, ...DICE_CHECKS, probe: PROBE_FORM },
	perSeat: PER_SEAT
};
export const nightForms = ({ night }: Pick<NightParts, 'night'>): FormKit =>
	night.dice ? DICE_FORMS : CARD_FORMS;

/**
 * Where in a one night game a step or check is, as the part its flowchart draws it under
 * (`flow-parts.ts` has a board game's).
 */
export function nightPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return entry.step in VOTE_STEPS ? 'wins' : 'night';
	if (entry.probe === 'night.deal' || entry.probe === 'night.cards') return 'setup';
	if (entry.probe !== TABLE) return 'night';
	return entry.at?.startsWith('end') ? 'wins' : undefined;
}
