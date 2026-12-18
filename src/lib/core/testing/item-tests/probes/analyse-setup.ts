import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		"The setup check of `players` players with the characters `inPlay` (Fabled and Loric included), on the script's game: { expected, reasons, warnings, ... }.",
	game: false,
	args: {
		players: { kind: 'players' },
		inPlay: { kind: 'characters' },
		travellers: { kind: 'number', optional: true }
	},
	run: (input, { players, inPlay, travellers }) => {
		const lookup = lookupOf(input);
		return analyseSetup({
			ruleset: rulesetOf(input.script),
			players: players as number,
			...(travellers === undefined ? {} : { travellers: travellers as number }),
			inPlay: (inPlay as string[]).map((id) => {
				const found = lookup.get(id);
				if (!found) throw new Error(`no character "${id}"`);
				return found;
			})
		});
	}
};
