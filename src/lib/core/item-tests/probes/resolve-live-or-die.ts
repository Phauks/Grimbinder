import { resolveLiveOrDie, type LiveOrDieChoice } from '#lib/core/rules/night/chosen-kills.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'resolveLiveOrDie',
	about:
		'What happens when the chosen players answer, `choices` in order ({ seatId: "@2", lives }): { allDie, results: { seatId, dead, died, revived } }.',
	game: true,
	args: { choices: { kind: 'any' } },
	run: (input, { choices }) => {
		const at = gameOf(input);
		return resolveLiveOrDie(at.game, choices as LiveOrDieChoice[]);
	}
};
