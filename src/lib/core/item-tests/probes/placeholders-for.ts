import { placeholdersFor } from '#lib/core/rules/night/night-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'placeholdersFor',
	about: "The reminders `character`'s night step places or removes on the `night`, or null.",
	game: false,
	args: { character: { kind: 'character' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return placeholdersFor(found, night as 'first' | 'other');
	}
};
