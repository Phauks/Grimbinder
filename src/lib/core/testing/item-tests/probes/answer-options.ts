import { answerOptions, nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'answerOptions',
	about:
		'The answers the Storyteller may give `seat` waking as `character` tonight (or on `night`), each { reason, value }; null when it gets no answer.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'], optional: true }
	},
	run: (input, { seat, character, night }) => {
		const at = gameOf(input);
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
