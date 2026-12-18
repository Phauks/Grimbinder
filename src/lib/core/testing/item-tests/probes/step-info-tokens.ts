import { stepInfoTokens } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stepInfoTokens',
	about:
		"The info tokens ({ id, ... }) `character`'s step offers on the `night`: those its night text names, then those its rules offer.",
	game: false,
	args: { character: { kind: 'character' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		return stepInfoTokens(found, text);
	}
};
