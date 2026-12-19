import type { CharacterGuess } from '#lib/core/model/types.ts';
import { correctGuesses } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'correctGuesses',
	about:
		'The `guesses` ([{ "seatId": "@2", "characterId": "damsel" }]) that name the character the seat really is.',
	game: true,
	args: { guesses: { kind: 'any' } },
	run: (input, { guesses }) => {
		const at = gameOf(input);
		return correctGuesses(at.game, guesses as CharacterGuess[], at.characters);
	}
};
