import { answerOptions, nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import type { NightAnswer } from '#lib/core/rules/night/info/reliability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'answerOptions',
	about:
		'The answers the Storyteller may give `seat` waking as `character` tonight (or on `night`), or for the answer `a` given as is, each { reason, value }; null when it gets no answer.',
	game: true,
	args: {
		seat: { kind: 'seat', optional: true },
		character: { kind: 'character', optional: true },
		night: { kind: 'choice', of: ['first', 'other'], optional: true },
		a: { kind: 'any', optional: true }
	},
	run: (input, { seat, character, night, a }) => {
		const at = gameOf(input);
		if (a !== undefined) return answerOptions(at.game, a as NightAnswer, at.characters);
		const answer = nightAnswer(
			at.game,
			seat as string,
			character as string,
			at.characters,
			undefined,
			night as 'first' | 'other' | undefined
		);
		return answer ? answerOptions(at.game, answer, at.characters) : null;
	}
};
