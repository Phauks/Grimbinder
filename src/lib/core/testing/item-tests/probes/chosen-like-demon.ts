import { chosenLikeDemon } from '#lib/core/rules/night/evil-info.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'chosenLikeDemon',
	about:
		'The seats `seat` chose as a Demon would, by the reminders their character marks choices with.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return chosenLikeDemon(at.game, seat as string, at.characters);
	}
};
