/**
 * A test's steps and checks as forms (M100; Trevor, 2026-12-18, picked A: Add a step and Add a
 * check beside the flowchart): what each asks for, and how its answers are written in the tests
 * file. The common checks have a form of their own in plain words ("Ana is dead"); every other
 * question the engine answers is the `probe` form, and any engine command the `do` one, so a
 * form can always write what the file can hold. An entry reads back into the form that would
 * write exactly it. A game of elections has steps and checks of its own (`election-forms.ts`).
 */
import { canonical } from '#lib/core/data/script-collections.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	BOARD_KIT,
	EXPECTATIONS,
	isCheck,
	type AnyKit,
	type ArgSpec,
	type Check,
	type Step
} from './format.ts';
import type { StepId } from './steps.ts';

/** What a form's field holds; each kind has one control in the Game designer. */
export type EntryFieldKind =
	| Exclude<ArgSpec['kind'], 'any'>
	/** A death's cause: a general one or the character that killed. */
	| 'cause'
	/** One of the character's reminders, by the form's `character`. */
	| 'label'
	/** A character type of the game, by id. */
	| 'type'
	/** An alignment of the game, by id. */
	| 'team'
	/** A game the app plays, or the one being written, by id. */
	| 'game'
	/** A card of the game (a policy, a role), a list of them in order, or how many of each. */
	| 'card'
	| 'cards'
	| 'cardCounts'
	/** What each seat rolled, the points each has, and the seat each votes for, in seat order. */
	| 'rolls'
	| 'points'
	| 'pointsAt'
	/** Yes or no from each seat, in seat order. */
	| 'yesNoAt'
	/** A list of texts, such as the words on a grid, or of some of the field's choices in turn. */
	| 'texts'
	| 'choices'
	| 'probe'
	| 'json';

export interface EntryField {
	key: string;
	kind: EntryFieldKind;
	optional?: boolean;
	/** A choice's options, or the only alignments a `team` may be. */
	of?: readonly string[];
	/** A seat may have nothing, for `pointsAt` and `yesNoAt`: null in its place. */
	blank?: boolean;
	/** The cards in the centre too, for `seats` that name cards (`centre-0`). */
	centre?: boolean;
}

export type EntryValues = Record<string, unknown>;
/** A step or check as the tests file writes it. */
export type RawEntry = Record<string, unknown>;

export interface EntryForm {
	fields: readonly EntryField[];
	/** True when it needs players at the table. */
	cast: boolean;
	/** The entry the answers write. */
	write(values: EntryValues): RawEntry;
	/** The answers that may have written the entry; `formOf` keeps them only if they do. */
	read(raw: RawEntry): EntryValues | undefined;
}

export const field = (
	key: string,
	kind: EntryFieldKind,
	more: Partial<EntryField> = {}
): EntryField => ({
	key,
	kind,
	...more
});
const seat = field('seat', 'seat');
const character = field('character', 'character');
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A step whose value is one field. */
export function oneField(step: string, only: EntryField): EntryForm {
	return {
		fields: [only],
		cast: true,
		write: (v) => ({ [step]: v[only.key] }),
		read: (raw) => ({ [only.key]: raw[step] })
	};
}

/** A step whose value is a list, one field each, the last left out while it is empty. */
function listFields(step: StepId, fields: readonly EntryField[]): EntryForm {
	return {
		fields,
		cast: true,
		write: (v) => ({
			[step]: fields.map((f) => v[f.key]).filter((x, i) => !fields[i].optional || x !== undefined)
		}),
		read: (raw) => {
			const list = listOf(raw[step]);
			return Object.fromEntries(fields.map((f, i) => [f.key, list[i]]));
		}
	};
}

export function flagStep(step: string): EntryForm {
	return { fields: [], cast: true, write: () => ({ [step]: true }), read: () => ({}) };
}

/** The steps' forms, the common ones first. */
export const STEP_FORMS: Record<StepId, EntryForm> = {
	dies: {
		fields: [seat, field('cause', 'cause', { optional: true })],
		cast: true,
		write: (v) => ({ dies: v.cause === undefined ? v.seat : [v.seat, v.cause] }),
		read: ({ dies }) =>
			Array.isArray(dies) ? { seat: dies[0] as unknown, cause: dies[1] as unknown } : { seat: dies }
	},
	nominate: listFields('nominate', [field('by', 'seat'), field('nominee', 'seat')]),
	votes: oneField('votes', field('seats', 'seats')),
	execute: oneField('execute', seat),
	dusk: flagStep('dusk'),
	newDay: flagStep('newDay'),
	becomes: listFields('becomes', [
		seat,
		character,
		field('alignment', 'team', { of: ['good', 'evil'], optional: true })
	]),
	reminder: listFields('reminder', [seat, character, field('label', 'label')]),
	moves: listFields('moves', [character, field('label', 'label'), seat]),
	drunk: oneField('drunk', seat),
	poisoned: oneField('poisoned', seat),
	rule: oneField('rule', character),
	nomineeChose: oneField('nomineeChose', seat),
	do: oneField('do', field('command', 'json'))
};

/** The part of the game record a seat's field is, as `game.at` takes its path. */
const seatPath = (v: EntryValues, part: string) => `seats.@${String(v.seat)}.${part}`;
function seatAt(raw: RawEntry, part: string): number | string | undefined {
	const m = typeof raw.path === 'string' ? /^seats\.@([^.]+)\.(.+)$/.exec(raw.path) : null;
	if (m?.[2] !== part) return undefined;
	return /^\d+$/.test(m[1]) ? Number(m[1]) : m[1];
}

const YES_NO = ['yes', 'no'] as const;
const yes = (value: boolean) => (value ? 'yes' : 'no');

/** Any check of any kind of game: its question, then `probeFields`. */
export const PROBE_FORM: EntryForm = {
	fields: [field('probe', 'probe')],
	cast: false,
	write: writeProbe,
	read: readProbe
};

/** The common checks' forms, then `probe`, which writes any check. */
export const CHECK_FORMS = {
	alive: {
		fields: [seat, field('state', 'choice', { of: ['dead', 'alive'] })],
		cast: true,
		write: (v) => ({ probe: 'game.at', path: seatPath(v, 'dead'), is: v.state === 'dead' }),
		read: (raw) => ({ seat: seatAt(raw, 'dead'), state: raw.is === true ? 'dead' : 'alive' })
	},
	wins: {
		fields: [field('team', 'team')],
		cast: true,
		write: (v) => ({ probe: 'game.ends', includes: { winner: v.team } }),
		read: ({ includes }) => (isObject(includes) ? { team: includes.winner } : undefined)
	},
	goesOn: {
		fields: [],
		cast: true,
		write: () => ({ probe: 'game.ends', is: [] }),
		read: () => ({})
	},
	votesNeeded: {
		fields: [field('votes', 'number')],
		cast: true,
		write: (v) => ({ probe: 'day.votesNeeded', is: v.votes }),
		read: (raw) => ({ votes: raw.is })
	},
	mayNominate: {
		fields: [seat, field('may', 'choice', { of: YES_NO })],
		cast: true,
		write: (v) => ({ probe: 'mayNominate', seat: v.seat, is: v.may === 'yes' }),
		read: (raw) => ({ seat: raw.seat, may: yes(raw.is === true) })
	},
	wakes: {
		fields: [
			character,
			field('night', 'choice', { of: ['first', 'other'] }),
			field('wakes', 'choice', { of: YES_NO })
		],
		cast: true,
		write: (v) => ({
			probe: 'night.steps',
			night: v.night,
			contains: v.character,
			...(v.wakes === 'no' ? { not: true } : {})
		}),
		read: (raw) => ({
			character: raw.contains,
			night: raw.night,
			wakes: yes(raw.not !== true)
		})
	},
	isCharacter: {
		fields: [seat, character],
		cast: true,
		write: (v) => ({ probe: 'game.at', path: seatPath(v, 'characterId'), is: v.character }),
		read: (raw) => ({ seat: seatAt(raw, 'characterId'), character: raw.is })
	},
	deals: {
		fields: [field('players', 'players'), field('count', 'number'), field('type', 'type')],
		cast: false,
		write: (v) => ({
			probe: 'setup.counts',
			players: v.players,
			matches: { [String(v.type)]: v.count }
		}),
		read: ({ players, matches }) => {
			const [type, count] = Object.entries(isObject(matches) ? matches : {})[0] ?? [];
			return { players, type, count };
		}
	},
	game: {
		fields: [field('game', 'game')],
		cast: false,
		write: (v) => ({ probe: 'script.game', is: v.game }),
		read: (raw) => ({ game: raw.is })
	},
	probe: PROBE_FORM
} satisfies Record<string, EntryForm>;

export type BoardFormId = StepId | keyof typeof CHECK_FORMS;

/** One kind of game's forms, the common ones first, and the kit its tests are read with. */
export interface FormKit {
	kit: AnyKit;
	steps: Readonly<Record<string, EntryForm>>;
	/** `probe` is the last, and writes any check. */
	checks: Readonly<Record<string, EntryForm>>;
	/** Steps whose value lists one thing for each seat, with what a new player's is by their role. */
	perSeat?: Readonly<Record<string, (others: readonly unknown[], role: string) => unknown>>;
}

export const BOARD_FORMS: FormKit = { kit: BOARD_KIT, steps: STEP_FORMS, checks: CHECK_FORMS };

export function entryForm(id: string, forms = BOARD_FORMS): EntryForm {
	return (forms.steps[id] ?? forms.checks[id])!;
}

/** The keys of the `probe` form that are not one of its probe's arguments. */
const ARG = 'arg.';

/** The `probe` form's fields once a probe is chosen: its arguments, then what must be so. */
export function probeFields(id: unknown, { kit } = BOARD_FORMS): EntryField[] {
	const first = PROBE_FORM.fields;
	const probe = typeof id === 'string' ? kit.probes[id] : undefined;
	if (!probe) return [...first];
	return [
		...first,
		...Object.entries(probe.args).map(([key, spec]) => ({
			key: ARG + key,
			kind: spec.kind === 'any' ? ('json' as const) : spec.kind,
			...(spec.optional ? { optional: true } : {}),
			...(spec.kind === 'choice' ? { of: spec.of } : {})
		})),
		field('at', 'text', { optional: true }),
		field('expect', 'choice', { of: EXPECTATIONS.flatMap((e) => [e, `${e}Not`]) }),
		field('value', 'json')
	];
}

/** A probe's argument by its own name, for its label. */
export function argName(key: string): string | undefined {
	return key.startsWith(ARG) ? key.slice(ARG.length) : undefined;
}

function writeProbe(v: EntryValues): RawEntry {
	const expect = String(v.expect);
	const not = expect.endsWith('Not');
	return {
		probe: v.probe,
		...Object.fromEntries(
			Object.entries(v).flatMap(([key, value]) => {
				const arg = argName(key);
				return arg === undefined || value === undefined ? [] : [[arg, value]];
			})
		),
		...(v.at === undefined || v.at === '' ? {} : { at: v.at }),
		...(not ? { not: true } : {}),
		[not ? expect.slice(0, -'Not'.length) : expect]: v.value
	};
}

function readProbe(raw: RawEntry): EntryValues | undefined {
	const expect = EXPECTATIONS.find((e) => e in raw);
	if (!expect) return undefined;
	const args = Object.entries(raw).filter(
		([key]) => key !== 'probe' && key !== 'at' && key !== 'not' && key !== expect
	);
	return {
		probe: raw.probe,
		...Object.fromEntries(args.map(([key, value]) => [ARG + key, value])),
		...(raw.at === undefined ? {} : { at: raw.at }),
		expect: raw.not === true ? `${expect}Not` : expect,
		value: raw[expect]
	};
}

/** The form an entry was written with, and its answers: its own plain one, or any check's. */
export function formOf(
	raw: RawEntry,
	forms = BOARD_FORMS
): { id: string; values: EntryValues } | undefined {
	const step = Object.keys(raw)[0];
	const ids = 'probe' in raw ? Object.keys(forms.checks) : step in forms.steps ? [step] : [];
	const written = canonical(raw);
	for (const id of ids) {
		const form = entryForm(id, forms);
		const values = form.read(raw);
		if (values && canonical(form.write(values)) === written) return { id, values };
	}
	return undefined;
}

/** A read step or check as the tests file writes it. */
export function rawEntry(entry: Step<string> | Check<string>): RawEntry {
	if (!isCheck(entry)) return { [entry.step]: entry.value };
	return {
		probe: entry.probe,
		...entry.args,
		...(entry.at === undefined ? {} : { at: entry.at }),
		...(entry.not ? { not: true } : {}),
		[entry.expect]: entry.value
	};
}
