import { nightTextSegments, placeholdersFor } from '#lib/core/rules/night/night-text.ts';
import { nightTextPlain } from '../../plain-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightTextSegments',
	about:
		"`character`'s night text on the `night`, with its reminders placed or removed there, written out: tokens as [+Chosen], info tokens as «You are», characters as {imp}; null when it has none.",
	game: false,
	args: { character: { kind: 'character' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		if (text === undefined) return null;
		const placeholders = placeholdersFor(found, night as 'first' | 'other');
		return nightTextPlain(nightTextSegments(text, found, placeholders ? { placeholders } : {}));
	}
};
