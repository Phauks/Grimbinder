import { planBag } from '#lib/core/rules/setup/bag-plan.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'planBag',
	about:
		'The bag for the `selection` ({ "chef": 1, ... }) from the characters `scriptCharacters`: { tiles, standIns, unseated, ... }.',
	game: false,
	args: { selection: { kind: 'any' }, scriptCharacters: { kind: 'characters' } },
	run: (input, { selection, scriptCharacters }) => {
		const lookup = lookupOf(input);
		return planBag({
			selection: selection as Record<string, number>,
			scriptCharacters: (scriptCharacters as string[]).map((id) => {
				const found = lookup.get(id);
				if (!found) throw new Error(`no character "${id}"`);
				return found;
			}),
			lookup: (id) => lookup.get(id)
		});
	}
};
