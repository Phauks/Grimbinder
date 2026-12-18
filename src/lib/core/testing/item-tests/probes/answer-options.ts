import { answerOptions } from '#lib/core/rules/night/info/answers.ts';
import type { NightAnswer } from '#lib/core/rules/night/info/reliability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'answerOptions',
	about:
		'The answers the Storyteller may give for `a`, a `nightAnswer` answer (as that probe gives it): { reason, value }, the true one first.',
	game: true,
	args: { a: { kind: 'any' } },
	run: (input, { a }) => {
		const at = gameOf(input);
		return answerOptions(at.game, a as NightAnswer, at.characters);
	}
};
