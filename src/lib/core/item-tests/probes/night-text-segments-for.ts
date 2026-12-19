import { nightTextSegmentsFor } from '#lib/core/rules/night/night-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightTextSegmentsFor',
	about:
		'`character`\'s night text on the `first` or `other` nights as drawn: { kind: "text", text }, { kind: "reminder", label, action? }, ...; null when it has none.',
	game: false,
	args: { character: { kind: 'character' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		return text ? nightTextSegmentsFor(found, text, night as 'first' | 'other') : null;
	}
};
