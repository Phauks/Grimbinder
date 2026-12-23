/**
 * The forms of a secret word game's tests (`word-games.ts`), beside a board game's
 * (`entry-forms.ts`): what can happen in a round of clues and a vote, and what a check asks, in
 * plain words, with `probe` for any other question. Every step has a form, so the Game designer
 * writes whatever a tests file can hold.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { MASTER } from '#lib/core/word-games/clues.ts';
import {
	field,
	flagStep,
	oneField,
	PROBE_FORM,
	type EntryForm,
	type FormKit
} from './entry-forms.ts';
import { isCheck, type Check, type Step } from './format.ts';
import { WORD_KIT, type WordStepId } from './word-games.ts';

const seat = field('seat', 'seat');
const word = field('word', 'text');

const STEPS = {
	looked: flagStep('looked'),
	clues: {
		// None is every one left before the vote.
		fields: [field('clues', 'number', { optional: true })],
		cast: true,
		write: (v) => ({ clues: v.clues ?? 'all' }),
		read: ({ clues }) => (clues === 'all' ? {} : { clues })
	},
	votedFor: {
		// None is a tie.
		fields: [field('votedFor', 'seat', { optional: true })],
		cast: true,
		write: (v) => ({ votedFor: v.votedFor ?? null }),
		read: ({ votedFor }) => (votedFor === null ? {} : { votedFor })
	},
	votes: oneField('votes', field('votes', 'pointsAt', { blank: true })),
	guesses: oneField('guesses', word),
	marked: oneField('marked', field('right', 'boolean')),
	goesOn: flagStep('goesOn'),
	nextRound: flagStep('nextRound'),
	opens: oneField('opens', seat),
	rounds: oneField('rounds', field('rounds', 'number')),
	writes: oneField('writes', word),
	grid: oneField('grid', field('grid', 'texts')),
	points: oneField('points', field('points', 'points'))
} satisfies Record<WordStepId, EntryForm>;

const TABLE = 'word.table';
const CARD = 'word.seat';

/** A check of one thing the whole table sees. */
const seen = (at: string, what: ReturnType<typeof field>): EntryForm => ({
	fields: [what],
	cast: true,
	write: (v) => ({ probe: TABLE, at, is: v[what.key] }),
	read: ({ is }) => ({ [what.key]: is })
});
/** A check of one thing on a seat's card. */
const onCard = (at: string, what: ReturnType<typeof field>): EntryForm => ({
	fields: [seat, what],
	cast: true,
	write: (v) => ({ probe: CARD, seat: v.seat, at, is: v[what.key] }),
	read: ({ seat: of, is }) => ({ seat: of, [what.key]: is })
});
/** A seat a free-form value names ("@2"), as a form has it. */
function seatRef(text: unknown): number | string | undefined {
	const ref = typeof text === 'string' && text.startsWith('@') ? text.slice(1) : undefined;
	return ref !== undefined && /^\d+$/.test(ref) ? Number(ref) : ref;
}

const CHECKS = {
	ends: seen('end.outcome', field('outcome', 'choice', { of: ['caught', 'escaped', 'guessed'] })),
	seatWins: {
		fields: [seat],
		cast: true,
		write: (v) => ({ probe: 'word.winners', includes: `@${String(v.seat)}` }),
		read: ({ includes }) => ({ seat: seatRef(includes) })
	},
	isNow: seen(
		'phase',
		field('phase', 'choice', { of: ['word', 'deal', 'clues', 'vote', 'guess', 'out', 'done'] })
	),
	clueFrom: {
		fields: [seat],
		cast: true,
		write: (v) => ({ probe: TABLE, at: 'now.seat', is: `@${String(v.seat)}` }),
		read: ({ is }) => ({ seat: seatRef(is) })
	},
	seesWord: onCard('card.word', word),
	seesRole: onCard('card.role', field('type', 'type')),
	hasPoints: {
		fields: [seat, field('count', 'number')],
		cast: true,
		write: (v) => ({ probe: TABLE, at: `points.@${String(v.seat)}`, is: v.count }),
		read: ({ at, is }) => ({ seat: seatRef(String(at).replace(/^points\./, '')), count: is })
	},
	deals: {
		fields: [field('players', 'players'), field('count', 'number'), field('type', 'type')],
		cast: false,
		write: (v) => ({
			probe: 'word.deal',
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

export type WordFormId = WordStepId | keyof typeof CHECKS;

export const WORD_FORMS: FormKit = {
	kit: WORD_KIT,
	steps: STEPS,
	checks: CHECKS,
	// The player who writes the word has no vote.
	perSeat: { votes: (_, role) => (role === MASTER ? null : 0), points: () => 0 }
};

type WordPart = 'cards' | 'clues' | 'vote';
/** The part of the game each step is in, as its flowchart draws it. */
const STEP_PARTS: Record<WordStepId, WordPart> = {
	// A round's word is on the cards as they are dealt.
	writes: 'cards',
	grid: 'cards',
	looked: 'cards',
	rounds: 'clues',
	opens: 'clues',
	clues: 'clues',
	votes: 'vote',
	votedFor: 'vote',
	guesses: 'vote',
	marked: 'vote',
	goesOn: 'vote',
	nextRound: 'vote',
	points: 'vote'
};

/** What the table sees, by the part it is of. */
const TABLE_PARTS: readonly [RegExp, WordPart][] = [
	[/^(end|out|points)/, 'vote'],
	[/^(now|round)/, 'clues'],
	[/^(word|grid|category|master)/, 'cards']
];

/**
 * Where in a secret word game a step or check is, as the part its flowchart draws it under
 * (`flow-parts.ts` has a board game's).
 */
export function wordPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step as WordStepId];
	if (entry.probe === 'word.deal' || entry.probe === CARD) return 'cards';
	if (entry.probe === 'word.winners') return 'vote';
	return TABLE_PARTS.find(([at]) => at.test(entry.at ?? ''))?.[1];
}
