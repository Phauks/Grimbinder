import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'infoPicker',
	about:
		'What `seat` waking as `character` may be told tonight (or on `night`): the picker, or null when it learns nothing.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'], optional: true }
	},
	run: (input, { seat, character, night }) => {
		const at = gameOf(input);
		return infoPicker(
			at.game,
			seat as string,
			character as string,
			at.characters,
			night as 'first' | 'other' | undefined
		);
	}
};
