import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { gameOf, type Probe } from './probe.ts';

/** The setup check for the cast: the counts it expects and its warnings. */
export const probe: Probe = {
	id: 'setup.check',
	about:
		'The setup check of the cast: `expected`, the counts of each type it allows, and `warnings`, their codes.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		const inPlay = at.game.seating.flatMap((id) => {
			const characterId = at.game.seats[id].characterId;
			const character = characterId === undefined ? undefined : at.characters.get(characterId);
			return character ? [character] : [];
		});
		const analysis = analyseSetup({
			ruleset: rulesetOf(input.script),
			players: at.game.seating.length,
			inPlay
		});
		return { expected: analysis.expected, warnings: analysis.warnings.map((w) => w.code) };
	}
};
