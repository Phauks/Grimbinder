import { infoPicker, infoRecord, type InfoChoice } from '#lib/core/rules/night/info/picker.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'infoRecord',
	about:
		'What recording the info `choice` for `seat` waking as `character` tonight (or on `night`) writes: its `text` (seats and characters by id), the `reminders` it places and any `abnormal`; null when the character learns nothing.',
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
		const names = { seat: (id: string) => id, character: (id: string) => id };
		return picker ? infoRecord(picker, choice as InfoChoice, names, at.game, at.characters) : null;
	}
};
