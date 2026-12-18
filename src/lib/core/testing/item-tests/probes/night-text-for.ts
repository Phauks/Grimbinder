import { nightTextFor } from '#lib/core/rules/night/night-text.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightTextFor',
	about:
		"`character`'s night text on the `first` or `other` nights, the fuller one with `full`: { text, ... }; null when it has none.",
	game: false,
	args: {
		character: { kind: 'character' },
		night: { kind: 'choice', of: ['first', 'other'] },
		full: { kind: 'boolean', optional: true }
	},
	run: (input, { character, night, full }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return (
			nightTextFor(found, night as 'first' | 'other', { full: full as boolean | undefined }) ?? null
		);
	}
};
