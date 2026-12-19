import { storytellerGains } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'storytellerGains',
	about:
		"The ability the Storyteller gains when `by` changes the living player in `seat`, by a jinx (the Summoner's), or null.",
	game: true,
	args: { seat: { kind: 'seat' }, by: { kind: 'character' } },
	run: (input, { seat, by }) => {
		const at = gameOf(input);
		return storytellerGains(at.game, seat as string, by as string, at.characters);
	}
};
