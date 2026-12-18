import type { Character } from '#lib/core/data/index.ts';
import { evilTeamInfoRemovedBy } from '#lib/core/rules/setup/teensyville.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'evilTeamInfoRemovedBy',
	about:
		'The character of `inPlay` (character ids) that removes the Minion info and Demon info, or null.',
	game: false,
	args: { inPlay: { kind: 'characters' } },
	run: (input, { inPlay }) => {
		const lookup = lookupOf(input);
		const characters = (inPlay as string[]).map((id): Character => {
			const found = lookup.get(id);
			if (!found) throw new Error(`no character "${id}"`);
			return found;
		});
		return evilTeamInfoRemovedBy(characters) ?? null;
	}
};
