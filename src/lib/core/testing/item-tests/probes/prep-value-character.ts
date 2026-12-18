import { prepValueCharacter } from '#lib/core/rules/setup/setup-reminders.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'prepValueCharacter',
	about:
		'Which characters `characterId`\'s setup value `key` names ("good"), or null when it names none.',
	game: false,
	args: { characterId: { kind: 'character' }, key: { kind: 'text' } },
	run: (input, { characterId, key }) =>
		prepValueCharacter(characterId as string, key as string, lookupOf(input))
};
