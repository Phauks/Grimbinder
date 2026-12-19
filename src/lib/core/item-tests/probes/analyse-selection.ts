import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { analyseSelection, type BagSelection } from '#lib/core/rules/setup/bag-plan.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSelection',
	about:
		"The bag check for `players` players with the characters `selection` picked ({ id: copies }), in the script's order (or `scriptOrder`): `expected`, `warnings`, `notes`, `reasons`, `modifiers`.",
	game: false,
	args: {
		players: { kind: 'players' },
		selection: { kind: 'any' },
		scriptOrder: { kind: 'characters', optional: true }
	},
	run: (input, { players, selection, scriptOrder }) => {
		const lookup = lookupOf(input);
		return analyseSelection({
			script: input.script,
			players: players as number,
			selection: selection as BagSelection,
			scriptOrder: (scriptOrder as string[] | undefined) ?? scriptCharacterIds(input.script),
			lookup: (id) => lookup.get(id)
		});
	}
};
