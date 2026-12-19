import { storytellerVisit } from '#lib/core/rules/abilities/storytellers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'storytellerVisit',
	about:
		'Which of two Storytellers `seat` chose to get info from, and whether that one lies: { storyteller, by, lies }; null when there is one Storyteller.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return storytellerVisit(at.game, seat as string, at.characters);
	}
};
