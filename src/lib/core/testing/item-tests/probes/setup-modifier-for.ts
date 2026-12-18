import { setupModifierFor } from '#lib/core/rules/setup/setup-modifiers.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'setupModifierFor',
	about:
		'How `character` changes setup: { id, summary, ops, notes?, ... }; null when it changes nothing.',
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return setupModifierFor(found) ?? null;
	}
};
