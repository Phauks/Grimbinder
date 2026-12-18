import { answerOptions, nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'answerOptions',
	about:
		'Every answer the Storyteller may give `seat` waking as `character` tonight (its `nightAnswer`), as { reason, value }; [] when only the truth may be given; null when it learns nothing.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		const answer = nightAnswer(at.game, seat as string, character as string, at.characters);
		return answer ? answerOptions(at.game, answer, at.characters) : null;
	}
};
