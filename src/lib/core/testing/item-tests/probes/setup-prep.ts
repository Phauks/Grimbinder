import { setupPrep } from '#lib/core/rules/setup/setup-reminders.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'setupPrep',
	about: "What the Storyteller prepares at setup for `character`: each step's tokens and target.",
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const lookup = lookupOf(input);
		const found = lookup.get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return setupPrep(found.id, found.name, lookup);
	}
};
