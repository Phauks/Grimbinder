import { cardsOnLines, stepInfoCards } from '#lib/core/rules/night/info-token-characters.ts';
import { nightTextStepLines, stepNightText } from '#lib/core/rules/night/night-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'cardsOnLines',
	about:
		"Where `character`'s night step on the `first` or `other` nights shows its info cards, in the game when there is a cast: `onLine`, the cards on each line of its text, and the `rest`.",
	game: false,
	args: {
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'] }
	},
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		const steps = stepNightText({ character: found, reminder: text }, night as 'first' | 'other');
		const lines = steps ? nightTextStepLines(steps) : [];
		const context = input.at ? { game: input.at.game, characters: input.at.characters } : {};
		return cardsOnLines(lines, stepInfoCards(found, text, context));
	}
};
