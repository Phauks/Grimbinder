import { abilityChoice } from '#lib/core/rules/abilities/chosen-ability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'abilityChoice',
	about:
		'What choosing the ability of `characterId` (none: taking the choice back) as `via` on `seat` does: { dropReminders, hold?, tokenOn?, dropHeld? }, or null.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		via: { kind: 'character' },
		characterId: { kind: 'character', optional: true }
	},
	run: (input, { seat, via, characterId }) => {
		const at = gameOf(input);
		return abilityChoice(
			at.game,
			seat as string,
			via as string,
			characterId as string | undefined,
			at.characters
		);
	}
};
