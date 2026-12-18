import { replacingReminder } from '#lib/core/rules/abilities/becomes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'replacingReminder',
	about:
		"`character`'s reminder that says its carrier truly is that character ({ characterId, label }); null when it has none.",
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => replacingReminder(character as string, lookupOf(input))
};
