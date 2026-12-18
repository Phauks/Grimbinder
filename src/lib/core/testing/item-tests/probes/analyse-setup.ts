import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		'The setup check of the cast (for `players`, else the size of the cast), in full: `expected` and `chosen` counts by type, `warnings` ({ code, characters? }), `notes`, ...',
	game: true,
	args: { players: { kind: 'players', optional: true } },
	run: (input, { players }) => {
		const at = gameOf(input);
		const inPlay = at.game.seating.flatMap((id) => {
			const characterId = at.game.seats[id].characterId;
			const character = characterId === undefined ? undefined : at.characters.get(characterId);
			return character ? [character] : [];
		});
		return analyseSetup({
			ruleset: rulesetOf(input.script),
			players: (players as number | undefined) ?? at.game.seating.length,
			inPlay,
			findById: (id) => at.characters.get(id)
		});
	}
};
