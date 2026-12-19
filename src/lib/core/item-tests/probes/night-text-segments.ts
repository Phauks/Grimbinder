import { nightTextSegments, placeholdersFor } from '#lib/core/rules/night/night-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightTextSegments',
	about:
		'The segments of `character`\'s TPI night text on the `night`, with its reminder mapping: text, characters, info tokens, reminders and the death marker ({ kind: "dead", action: "place" }).',
	game: false,
	args: { character: { kind: 'character' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		const placeholders = placeholdersFor(found, night as 'first' | 'other');
		return nightTextSegments(text ?? '', found, placeholders ? { placeholders } : {});
	}
};
