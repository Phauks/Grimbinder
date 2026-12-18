import { stepInfoCards } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stepInfoCards',
	about:
		"The info cards `character`'s night step shows on the `first` or `other` nights (its night reminder there): { token, filled, ... }; `changed`, the characters the step changed players into tonight.",
	game: false,
	args: {
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'] },
		changed: { kind: 'characters', optional: true }
	},
	run: (input, { character, night, changed }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		return stepInfoCards(found, text, changed ? { changed: changed as string[] } : {});
	}
};
