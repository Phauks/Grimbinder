import { stepInfoCards } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stepInfoCards',
	about:
		"The info token cards `character`'s step offers on the `night`, as its night text names them, filled in: `changed` are the characters the step changed players into, `prepValues` the game's prep values; with a cast, in its game.",
	game: false,
	args: {
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'] },
		changed: { kind: 'characters', optional: true },
		prepValues: { kind: 'any', optional: true }
	},
	run: (input, { character, night, changed, prepValues }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		return stepInfoCards(found, text, {
			...(input.at ? { game: input.at.game, characters: input.at.characters } : {}),
			...(changed === undefined ? {} : { changed: changed as string[] }),
			...(prepValues === undefined ? {} : { prepValues: prepValues as Record<string, string> })
		});
	}
};
