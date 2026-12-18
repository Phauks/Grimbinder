import type { Character } from '#lib/core/data/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		'The setup check of `players` players with the characters `inPlay` (and the setup `abilities` players hold beyond their own): `expected` counts by type, `chosen`, `warnings` ({ code, message }) and more.',
	game: false,
	args: {
		players: { kind: 'players' },
		inPlay: { kind: 'characters' },
		abilities: { kind: 'characters', optional: true }
	},
	run: (input, { players, inPlay, abilities }) => {
		const lookup = lookupOf(input);
		const get = (id: string): Character => {
			const found = lookup.get(id);
			if (!found) throw new Error(`no character "${id}"`);
			return found;
		};
		return analyseSetup({
			players: players as number,
			inPlay: (inPlay as string[]).map(get),
			...(abilities ? { abilities: (abilities as string[]).map(get) } : {}),
			findById: (id) => lookup.get(id)
		});
	}
};
