import { stepInfoCards, type FillContext } from '#lib/core/rules/night/info-token-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stepInfoCards',
	about:
		"The info cards `character`'s step offers on the `night`, each filled in: { token, filled? }; with the game when there is a cast, the characters the step `changed` players into, and the game's `prepValues`.",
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
		const context: FillContext = {
			script: input.script,
			...(input.at ? { game: input.at.game, characters: input.at.characters } : {}),
			...(changed === undefined ? {} : { changed: changed as string[] }),
			...(prepValues === undefined ? {} : { prepValues: prepValues as Record<string, string> })
		};
		return stepInfoCards(found, text, context);
	}
};
