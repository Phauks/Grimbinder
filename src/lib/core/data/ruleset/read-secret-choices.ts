import { TYPE_ID } from '#lib/core/data/field-spec.ts';
import {
	CHOICE_NAME_LENGTH,
	MOST_CHOSEN_NUMBER,
	MOST_OPTIONS,
	MOST_SECRET_CHOICES,
	OPTION_ICON_LENGTH,
	OPTION_NAME_LENGTH
} from './parts/secretChoices.ts';
import type { GameParts } from './types.ts';

type SecretChoiceRule = GameParts['secretChoices'][number];
type Add = (key: string, message: string) => void;

const ID = 'lower-case letters, digits and hyphens';

/** Each has an id of its own, names that fit, and a way to win that what is chosen allows. */
export function checkSecretChoices(choices: readonly SecretChoiceRule[], add: Add): void {
	if (choices.length > MOST_SECRET_CHOICES) add('', `no more than ${MOST_SECRET_CHOICES}`);
	if (new Set(choices.map((c) => c.id)).size !== choices.length) add('', 'two share an id');
	choices.forEach((choice, i) =>
		checkSecretChoice(choice, (key, message) => add(`[${i}].${key}`, message))
	);
}

/** One of them; also what the room checks before it asks anyone (core/sync/room-secret-choice.ts). */
export function checkSecretChoice(choice: SecretChoiceRule, add: Add): void {
	if (!TYPE_ID.test(choice.id)) add('id', ID);
	checkName(choice.name, CHOICE_NAME_LENGTH, 'name', add);
	const { from, wins } = choice;
	if (from === 'list') checkOptions(choice.options ?? [], add);
	else if (choice.options) add('options', 'only a list has them');
	if (from !== 'number') {
		if (choice.most !== undefined) add('most', 'only a number has it');
	} else if (!choice.most || choice.most > MOST_CHOSEN_NUMBER)
		add('most', `must be 1 to ${MOST_CHOSEN_NUMBER}`);
	if (wins === 'beats' && !choice.options?.some((o) => o.beats?.length))
		add('wins', 'nothing in the list beats anything');
	if ((wins === 'highest' || wins === 'lowest') && from !== 'number')
		add('wins', 'only a number is highest or lowest');
}

function checkOptions(options: NonNullable<SecretChoiceRule['options']>, add: Add): void {
	if (options.length < 2 || options.length > MOST_OPTIONS)
		add('options', `must hold 2 to ${MOST_OPTIONS}`);
	const ids = new Set(options.map((o) => o.id));
	if (ids.size !== options.length) add('options', 'two share an id');
	options.forEach((option, n) => {
		const at = (field: string) => `options[${n}].${field}`;
		if (!TYPE_ID.test(option.id)) add(at('id'), ID);
		checkName(option.name, OPTION_NAME_LENGTH, at('name'), add);
		if (!option.icon.trim()) add(at('icon'), 'missing');
		else if (option.icon.length > OPTION_ICON_LENGTH) add(at('icon'), 'expected one emoji');
		for (const beaten of option.beats ?? []) {
			if (beaten === option.id) add(at('beats'), 'beats itself');
			else if (!ids.has(beaten)) add(at('beats'), `nothing in the list is “${beaten}”`);
		}
	});
}

function checkName(name: string, longest: number, at: string, add: Add): void {
	if (!name.trim()) add(at, 'missing');
	else if (name.length > longest) add(at, `no longer than ${longest} letters`);
}
