/**
 * The forms of a game of elections' tests (`elections.ts`), beside a board game's
 * (`entry-forms.ts`): what can happen in one and what a check asks, in plain words, with `probe`
 * for any other question. Every step has a form, so the Game designer writes whatever a tests
 * file can hold.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { ELECTION_KIT, type ElectionStepId } from './elections.ts';
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';

const seat = field('seat', 'seat');
const card = field('card', 'card');

const STEPS = {
	elect: oneField('elect', field('elected', 'seats')),
	nominate: oneField('nominate', field('nominated', 'seats')),
	votes: oneField('votes', field('voters', 'seats')),
	discard: oneField('discard', card),
	enact: oneField('enact', card),
	plays: oneField('plays', field('played', 'cards')),
	power: {
		fields: [field('target', 'seat', { optional: true })],
		cast: true,
		write: (v) => ({ power: v.target ?? true }),
		read: ({ power }) => (power === true ? {} : { target: power })
	},
	veto: flagStep('veto'),
	vetoAnswer: oneField('vetoAnswer', field('agree', 'boolean')),
	name: oneField('name', seat),
	deck: oneField('deck', field('top', 'cards')),
	enacted: oneField('enacted', field('counts', 'cardCounts')),
	leader: oneField('leader', seat)
} satisfies Record<ElectionStepId, EntryForm>;

const TABLE = 'election.table';
/** A part of what the table sees, after its path's `start`. */
const partAfter = (raw: Record<string, unknown>, start: string) =>
	typeof raw.at === 'string' && raw.at.startsWith(start) ? raw.at.slice(start.length) : undefined;

const CHECKS = {
	wins: {
		fields: [field('team', 'team')],
		cast: true,
		write: (v) => ({ probe: TABLE, matches: { winner: { team: v.team } } }),
		read: ({ matches }) =>
			isObject(matches) && isObject(matches.winner) ? { team: matches.winner.team } : undefined
	},
	goesOn: {
		fields: [],
		cast: true,
		write: () => ({ probe: TABLE, not: true, matches: { phase: 'over' } }),
		read: () => ({})
	},
	onTrack: {
		fields: [card, field('count', 'number')],
		cast: true,
		write: (v) => ({ probe: TABLE, at: `enacted.${String(v.card)}`, is: v.count }),
		read: (raw) => ({ card: partAfter(raw, 'enacted.'), count: raw.is })
	},
	failed: {
		fields: [field('count', 'number')],
		cast: true,
		write: (v) => ({ probe: TABLE, at: 'failed', is: v.count }),
		read: (raw) => ({ count: raw.is })
	},
	leads: {
		fields: [seat],
		cast: true,
		write: (v) => ({ probe: TABLE, at: 'leader', is: `@${String(v.seat)}` }),
		read: ({ is }) => {
			const ref = typeof is === 'string' && is.startsWith('@') ? is.slice(1) : undefined;
			return ref === undefined ? undefined : { seat: /^\d+$/.test(ref) ? Number(ref) : ref };
		}
	},
	deals: {
		fields: [field('players', 'players'), field('count', 'number'), field('type', 'type')],
		cast: false,
		write: (v) => ({
			probe: 'election.deal',
			players: v.players,
			matches: { [String(v.type)]: v.count }
		}),
		read: ({ players, matches }) => {
			const [type, count] = Object.entries(isObject(matches) ? matches : {})[0] ?? [];
			return { players, type, count };
		}
	},
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type ElectionFormId = ElectionStepId | keyof typeof CHECKS;

export const ELECTION_FORMS: FormKit = { kit: ELECTION_KIT, steps: STEPS, checks: CHECKS };

const POLICIES = 'election.policies';
const STEP_PARTS: Readonly<Record<string, string>> = {
	leader: 'election',
	elect: 'election',
	nominate: 'election',
	votes: 'election',
	plays: 'election.quests',
	name: 'wins'
};

/**
 * Where in a game of elections a step or check is, as the part its flowchart draws it under
 * (`flow-parts.ts` has a board game's).
 */
export function electionPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step] ?? POLICIES;
	if (entry.probe === 'election.deal') return 'setup';
	if (entry.probe === 'election.quests') return 'election.quests';
	if (entry.probe === 'election.powers' || entry.at?.startsWith('enacted')) return POLICIES;
	const winner = isObject(entry.value) && 'winner' in entry.value;
	return winner || entry.at?.startsWith('winner') ? 'wins' : undefined;
}
