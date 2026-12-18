import { replacingReminder } from '#lib/core/rules/abilities/becomes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'replacingReminder',
	about:
		"`characterId`'s reminder that says its carrier truly is that character ({ characterId, label }); null when it has none.",
	game: false,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => replacingReminder(characterId as string, lookupOf(input))
};
