import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { validInformation } from '#lib/core/rules/night/info/valid-info.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'validInformation',
	about:
		'The information `seat` waking as `character` may be given tonight (or on `night`), grouped: { seats?, number?, characterId?, reason, ... }; null when the character learns nothing.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'], optional: true }
	},
	run: (input, { seat, character, night }) => {
		const at = gameOf(input);
		const picker = infoPicker(
			at.game,
			seat as string,
			character as string,
			at.characters,
			night as 'first' | 'other' | undefined
		);
		return picker ? validInformation(at.game, picker) : null;
	}
};
