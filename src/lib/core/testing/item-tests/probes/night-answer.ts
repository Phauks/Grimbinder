import { nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightAnswer',
	about:
		'The true answer `seat` waking as `character` gets tonight, such as { kind: "number", value: 3 }; null when none.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		return nightAnswer(at.game, seat as string, character as string, at.characters);
	}
};
