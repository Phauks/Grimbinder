import { extraNominationOpen } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'extraNominationOpen',
	about:
		"Whether `nominator`'s next nomination today is an extra one their character allows after an execution (the Butcher's).",
	game: true,
	args: { nominator: { kind: 'seat' } },
	run: (input, { nominator }) => {
		const at = gameOf(input);
		return extraNominationOpen(at.game, nominator as string, at.characters);
	}
};
