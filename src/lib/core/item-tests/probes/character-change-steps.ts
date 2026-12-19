import { changedCharacters } from '#lib/core/engine/index.ts';
import { withCharacterChangeSteps } from '#lib/core/rules/night/character-changes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'characterChangeSteps',
	about:
		"The night steps added for each character change since dawn: { changed: { seatId, characterId }, reminder }, the step's text.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		const changes = changedCharacters(at.session.log, at.game);
		return withCharacterChangeSteps(at.game, [], changes, at.characters);
	}
};
