import type { Character } from '#lib/core/data/index.ts';
import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { randomSelection, type BagSelection } from '#lib/core/rules/setup/bag-plan.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'randomSelection',
	about:
		"The bag filled at random around `selection` for `players` players from the script's characters, with `random` the number each random pick draws in [0, 1): { id: copies }.",
	game: false,
	args: {
		players: { kind: 'players' },
		selection: { kind: 'any' },
		random: { kind: 'number' }
	},
	run: (input, { players, selection, random }) => {
		const lookup = lookupOf(input);
		const scriptOrder = scriptCharacterIds(input.script);
		return randomSelection({
			script: input.script,
			players: players as number,
			selection: selection as BagSelection,
			scriptCharacters: scriptOrder.flatMap((id) => lookup.get(id) ?? ([] as Character[])),
			scriptOrder,
			lookup: (id) => lookup.get(id),
			random: () => random as number
		});
	}
};
