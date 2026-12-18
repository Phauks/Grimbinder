import { nightTextSegmentsFor } from '#lib/core/rules/night/night-text.ts';
import { nightTextPlain } from '../../plain-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightTextSegmentsFor',
	about:
		"`character`'s night text on the `first` or `other` nights as the night sheet draws it, written out: reminders as [+Label] (placed) or [-Label] (removed).",
	game: false,
	args: {
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'] }
	},
	run: (input, { character, night }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		const text = night === 'first' ? found.firstNightReminder : found.otherNightReminder;
		if (text === undefined) return null;
		return nightTextPlain(nightTextSegmentsFor(found, text, night === 'first' ? 'first' : 'other'));
	}
};
