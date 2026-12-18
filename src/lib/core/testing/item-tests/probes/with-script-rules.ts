import { withScriptRules } from '#lib/core/data/script-rules.ts';
import type { ScriptMeta } from '#lib/core/data/index.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withScriptRules',
	about:
		"The character sheet of `characters` with the script's own rules from `meta` (its `bootlegger` lines) shown on the `bootlegger` character, added when not listed.",
	game: false,
	args: {
		characters: { kind: 'characters' },
		meta: { kind: 'any' },
		bootlegger: { kind: 'character' }
	},
	run: (input, { characters, meta, bootlegger }) => {
		const lookup = lookupOf(input);
		const character = (id: string) => {
			const found = lookup.get(id);
			if (!found) throw new Error(`no character "${id}"`);
			return found;
		};
		return withScriptRules(
			(characters as string[]).map(character),
			meta as ScriptMeta,
			character(bootlegger as string)
		);
	}
};
