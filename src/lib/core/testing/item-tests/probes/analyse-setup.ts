import type { Character } from '#lib/core/data/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		'The setup check for `players` players with the characters `inPlay` (and `abilities` held but not in play): { base, expected, warnings, ... }.',
	game: false,
	args: {
		players: { kind: 'players' },
		inPlay: { kind: 'characters' },
		travellers: { kind: 'number', optional: true },
		abilities: { kind: 'characters', optional: true }
	},
	run: (input, { players, inPlay, travellers, abilities }) => {
		const lookup = lookupOf(input);
		const get = (ids: unknown): Character[] =>
			(ids as string[]).map((id) => {
				const found = lookup.get(id);
				if (!found) throw new Error(`no character "${id}"`);
				return found;
			});
		return analyseSetup({
			players: players as number,
			inPlay: get(inPlay),
			...(travellers === undefined ? {} : { travellers: travellers as number }),
			...(abilities === undefined ? {} : { abilities: get(abilities) })
		});
	}
};
