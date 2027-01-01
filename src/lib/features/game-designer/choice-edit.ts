/** Adding and changing a game's secret choices in the Game designer (ChoicesPart.svelte). */
import { MOST_OPTIONS, type CHOICE_WINS } from '#lib/core/data/ruleset/parts/secretChoices.ts';
import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
import { readyChoices } from '#lib/features/secret-choice/offered.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { STAT_ICONS } from './stat-edit.ts';

type Option = NonNullable<SecretChoiceRule['options']>[number];
type Wins = (typeof CHOICE_WINS)[number];

/** The pictures offered; a file may hold any other emoji. */
export const CHOICE_ICONS: readonly string[] = [
	...['rock', 'page-with-curl', 'scissors', 'thumbs-up', 'cross-mark'],
	...STAT_ICONS
];

/** The ways to win that what is chosen allows. */
export const WINS_OF: Record<SecretChoiceRule['from'], readonly Wins[]> = {
	list: ['beats', 'alone', 'most', 'nobody'],
	number: ['highest', 'lowest', 'alone', 'most', 'nobody'],
	player: ['alone', 'most', 'nobody']
};

/** `base` with a number after it that none of `taken` has. */
function freeId(base: string, taken: readonly (string | undefined)[]): string {
	let n = 1;
	while (taken.includes(`${base}-${n}`)) n++;
	return `${base}-${n}`;
}

export const newOption = (have: readonly Partial<Option>[]): Option => ({
	id: freeId(
		'option',
		have.map((o) => o.id)
	),
	name: '',
	icon: CHOICE_ICONS.find((icon) => !have.some((o) => o.icon === icon)) ?? CHOICE_ICONS[0]
});

/** One to add beside `have`: the ready ones first, then an empty list of two. */
export function newChoice(have: readonly Partial<SecretChoiceRule>[]): SecretChoiceRule {
	const taken = have.map((c) => c.id);
	const ready = readyChoices().find((c) => !taken.includes(c.id));
	if (ready) return ready;
	const first = newOption([]);
	return {
		id: freeId('choice', taken),
		name: t('secret-choice.title'),
		from: 'list',
		options: [first, newOption([first])],
		...{ who: 'some', wins: 'most', draw: 'nobody', seen: 'everyone' }
	} as SecretChoiceRule;
}

/** The choice with `change`, holding only what goes with what is chosen now. */
export function changedChoice(
	choice: Partial<SecretChoiceRule>,
	change: Partial<SecretChoiceRule>
): SecretChoiceRule {
	const { options, most, ...rest } = { ...choice, ...change } as SecretChoiceRule;
	const first = newOption([]);
	const list = options ?? [first, newOption([first])];
	return {
		...rest,
		...(rest.from === 'list' ? { options: list } : {}),
		...(rest.from === 'number' ? { most: most ?? 10 } : {}),
		wins: WINS_OF[rest.from].includes(rest.wins) ? rest.wins : WINS_OF[rest.from][0]
	};
}

export const setOption = (
	options: readonly Option[],
	at: number,
	change: Partial<Option>
): Option[] => options.map((option, i) => (i === at ? { ...option, ...change } : option));

/** The list without one, which nothing left in it can then beat. */
export const withoutOption = (options: readonly Option[], at: number): Option[] =>
	options
		.filter((_, i) => i !== at)
		.map(({ beats, ...option }) => {
			const left = beats?.filter((id) => id !== options[at].id);
			return left?.length ? { ...option, beats: left } : option;
		});

export const canAddOption = (options: readonly Option[]): boolean => options.length < MOST_OPTIONS;
/** Two is the fewest there can be. */
export const canRemoveOption = (options: readonly Option[]): boolean => options.length > 2;
