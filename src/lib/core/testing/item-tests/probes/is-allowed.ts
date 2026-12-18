import { infoPicker, isAllowed, type InfoChoice } from '#lib/core/rules/night/info/picker.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'isAllowed',
	about:
		'Whether the info `choice` may be given to `seat` waking as `character` tonight (or on `night`), such as { "seats": ["@2"] }; null when the character learns nothing.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		character: { kind: 'character' },
		choice: { kind: 'any' },
		night: { kind: 'choice', of: ['first', 'other'], optional: true }
	},
	run: (input, { seat, character, choice, night }) => {
		const at = gameOf(input);
		const picker = infoPicker(
			at.game,
			seat as string,
			character as string,
			at.characters,
			night as 'first' | 'other' | undefined
		);
		return picker ? isAllowed(picker, choice as InfoChoice) : null;
	}
};
