import { infoPicker, infoRecord, type InfoChoice } from '#lib/core/rules/night/info/picker.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'infoRecord',
	about:
		'What giving `seat` waking as `character` the info `choice` tonight (or on `night`) records: { text, reminders: [{ seatId, reminder }], abnormal? }, seats and characters named by id; null when the character learns nothing.',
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
		const name = { seat: (id: string) => id, character: (id: string) => id };
		return picker ? infoRecord(picker, choice as InfoChoice, name, at.game, at.characters) : null;
	}
};
