import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'parseCharacterRules',
	about:
		'A rules block `raw` read as the data loader reads it, at `path`: { rules, issues }, the rules it keeps and the problems it found.',
	game: false,
	args: { raw: { kind: 'any' }, path: { kind: 'text' } },
	run: (_input, { raw, path }) => {
		const issues = new Issues();
		const rules = parseCharacterRules(raw, path as string, issues);
		return { rules: rules ?? null, issues: issues.list };
	}
};
