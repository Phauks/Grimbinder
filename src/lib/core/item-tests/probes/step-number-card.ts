import { stepInfoCards, stepNumberCard } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stepNumberCard',
	about:
		'The card `character`\'s night step on the `first` or `other` nights shows a number on: its own number card, or "Your number is".',
	game: false,
	args: { character: { kind: 'character' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		return stepNumberCard(stepInfoCards(found, text, { script: input.script }));
	}
};
