/**
 * The mode file guide stays current (Trevor, 2026-10-18: "keep it up to date at all times"):
 * every part, kind and field the format uses is described. When the revision goes up is
 * `kept-files.test.ts`'s to check.
 */
import { describe, expect, it } from 'vitest';
import { GUIDE_SECTIONS, GUIDE_TOP, MINIMAL_EXAMPLE, RULE_GUIDE_SECTIONS } from './format-guide.ts';
import { documentedFields } from './format-guide.test-support.ts';
import { RULE_MINIMAL_EXAMPLE } from './rule-guide.test-support.ts';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { ALL_MODES } from '#lib/core/testing/game-modes/index.ts';
import { MODE_SECTIONS, RULE_ONLY_SECTIONS } from './types.ts';
import { isFileField, parseGameMode, parseSpecialRule } from './validate.ts';

/**
 * Every field name in a file, at any depth. A rules block (`rules`) is a character's, described
 * by its parts (`data/parts/`) and read by their reader, so only its own name counts here.
 */
function keys(value: unknown, out: Set<string>) {
	if (Array.isArray(value)) for (const v of value) keys(v, out);
	else if (typeof value === 'object' && value !== null)
		for (const [k, v] of Object.entries(value)) {
			// A table's keys are player counts, not fields.
			if (!/^\d+$/.test(k)) out.add(k);
			if (k !== 'rules') keys(v, out);
		}
}

describe('the mode file guide', () => {
	it('describes every part, in Inspect’s order', () => {
		expect(GUIDE_SECTIONS.map((p) => p.part)).toEqual([...MODE_SECTIONS]);
	});

	it('says what every section, kind and field means', () => {
		for (const p of [...GUIDE_SECTIONS, ...RULE_GUIDE_SECTIONS]) {
			expect(p.about, p.part).not.toBe('');
			for (const k of p.kinds) expect(k.about, `${p.part} ${k.kind}`).not.toBe('');
			for (const f of [...p.fields, ...p.kinds.flatMap((k) => k.fields)])
				expect(f.about, `${p.part}.${f.name}`).not.toBe('');
		}
	});

	it('describes every field the built-in modes use', () => {
		const used = new Set<string>();
		for (const m of ALL_MODES) keys(m, used);
		const documented = documentedFields();
		const missing = [...used].filter((k) => !documented.has(k));
		expect(missing).toEqual([]);
	});

	it('describes every special rule part, kind and field the library uses', () => {
		expect(RULE_GUIDE_SECTIONS.map((p) => p.part)).toEqual([...RULE_ONLY_SECTIONS]);
		const used = new Set<string>();
		for (const r of SPECIAL_RULES) keys(r, used);
		expect([...used].filter((k) => !documentedFields().has(k))).toEqual([]);
		expect(parseSpecialRule(RULE_MINIMAL_EXAMPLE).ok).toBe(true);
	});

	it('reads every built-in rules block with the character reader, unchanged', () => {
		for (const file of [...ALL_MODES, ...SPECIAL_RULES]) {
			const parsed = file.kind === 'special-rule' ? parseSpecialRule(file) : parseGameMode(file);
			expect(parsed.ok ? [] : parsed.issues, file.id).toEqual([]);
			const read = parsed.ok ? ('rule' in parsed ? parsed.rule : parsed.mode) : undefined;
			expect(read?.rules, file.id).toEqual(file.rules);
		}
	});

	it('has a minimal example that is a valid mode', () => {
		expect(parseGameMode(MINIMAL_EXAMPLE).ok).toBe(true);
	});

	it('lists every field a file may have at its top', () => {
		const listed = GUIDE_TOP.map((f) => f.name);
		expect(listed.filter((name) => !isFileField(name))).toEqual([]);
		// Read on Workshop and Library files, but only a hint, so the guide leaves it out.
		expect(isFileField('kind')).toBe(true);
		expect(isFileField('extra')).toBe(false);
	});
});
