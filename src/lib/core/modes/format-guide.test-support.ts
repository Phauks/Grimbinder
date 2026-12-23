import type { FieldSpec } from '#lib/core/data/field-spec.ts';
import { GAME_PARTS } from '#lib/core/data/ruleset/parts/index.ts';
import { FILE_SECTIONS } from './types.ts';
import { SETUP_SPECS } from './setup-spec.ts';
import { GUIDE_TOP, SWITCH_FIELDS } from './mode-guide.ts';

/** Every field name the guide describes, at any depth: for the test that keeps it current. */
export function documentedFields(): Set<string> {
	// A link's title and url, and a game's version, are described in their field's own words.
	const names = new Set<string>(['title', 'url', 'version', 'modes', 'rules', ...FILE_SECTIONS]);
	for (const f of [...GUIDE_TOP, ...SWITCH_FIELDS]) names.add(f.name);
	const walk = (spec: FieldSpec) => {
		if (spec.kind === 'object')
			for (const f of spec.fields) {
				names.add(f.key);
				walk(f.spec);
			}
		else if (spec.kind === 'list' || spec.kind === 'byKey') walk(spec.of);
		else if (spec.kind === 'variants') for (const v of spec.variants) walk(v.spec);
	};
	for (const spec of Object.values(SETUP_SPECS)) walk(spec);
	// A mode's `game` holds parts of its game, each described by its own part file.
	for (const [part, { spec }] of Object.entries(GAME_PARTS)) {
		names.add(part);
		walk(spec);
	}
	return names;
}
