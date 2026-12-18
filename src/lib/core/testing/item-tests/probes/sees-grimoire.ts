import { seesGrimoire } from '#lib/core/rules/night/sees-grimoire.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'seesGrimoire',
	about: 'Whether `character` is shown the Grimoire at its night step.',
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return seesGrimoire(found);
	}
};
