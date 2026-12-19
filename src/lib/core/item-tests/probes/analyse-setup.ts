import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		'The setup check in full, for `players` (else the size of the cast) with `inPlay` (else the cast) `travellers` and gained `abilities`: `expected` and `chosen` counts by type, `warnings` ({ code, characters? }), `notes`, ...',
	game: false,
	args: {
		players: { kind: 'players', optional: true },
		inPlay: { kind: 'characters', optional: true },
		travellers: { kind: 'number', optional: true },
		abilities: { kind: 'characters', optional: true }
	},
	run: (input, { players, inPlay, travellers, abilities }) => {
		const lookup = lookupOf(input);
		const game = input.at?.game;
		const ids =
			(inPlay as string[] | undefined) ??
			game?.seating.flatMap((id) => game.seats[id].characterId ?? []) ??
			[];
		const count = (players as number | undefined) ?? game?.seating.length;
		if (count === undefined) throw new Error('analyseSetup needs `players` or a cast');
		const character = (id: string) => {
			const found = lookup.get(id);
			if (!found) throw new Error(`no character "${id}"`);
			return found;
		};
		return analyseSetup({
			ruleset: rulesetOf(input.script),
			players: count,
			...(travellers === undefined ? {} : { travellers: travellers as number }),
			inPlay: ids.map(character),
			...(abilities === undefined ? {} : { abilities: (abilities as string[]).map(character) }),
			findById: (id) => lookup.get(id)
		});
	}
};
