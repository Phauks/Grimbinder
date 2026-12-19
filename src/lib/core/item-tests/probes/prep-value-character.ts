import { prepValueCharacter } from '#lib/core/rules/setup/setup-reminders.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'prepValueCharacter',
	about:
		'Which characters `character`\'s setup value `key` names ("good"), or null when it names none.',
	game: false,
	args: { character: { kind: 'character' }, key: { kind: 'text' } },
	run: (input, { character, key }) =>
		prepValueCharacter(character as string, key as string, lookupOf(input))
};
