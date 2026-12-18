import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Character } from '#lib/core/data/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		'The setup check for `players` players with the characters `inPlay` dealt and the not-in-play `abilities` a player has: `expected` counts by type, `warnings` and `notes`.',
	game: false,
	args: {
		players: { kind: 'players' },
		inPlay: { kind: 'characters' },
		abilities: { kind: 'characters', optional: true }
	},
	run: (input, { players, inPlay, abilities }) => {
		const lookup = lookupOf(input);
		const character = (id: string): Character => {
			const found = lookup.get(id);
			if (!found) throw new Error(`no character "${id}"`);
			return found;
		};
		return analyseSetup({
			ruleset: rulesetOf(input.script),
			players: players as number,
			inPlay: (inPlay as string[]).map(character),
			abilities: ((abilities as string[] | undefined) ?? []).map(character),
			findById: (id) => lookup.get(id)
		});
	}
};
