/** What a chosen script brings to Modes and rules (Trevor, 2026-12-22, "On with the script"). */
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { describe, expect, it } from 'vitest';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import {
	defaultsOf,
	SPECIAL_RULE_FORMAT,
	withDefaults,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { scriptRuleFiles } from '#lib/core/modes/script-files.ts';
import { broughtOn, rulesFromScripts, rulesKey, SCRIPT_TEXT } from './script-rules.ts';

const own: SpecialRule = {
	kind: 'special-rule',
	format: SPECIAL_RULE_FORMAT,
	id: 'quiet-days',
	name: 'Quiet days',
	games: [{ id: 'botc', version: BOTC.version }],
	sources: [],
	setup: { text: ['Nobody whispers.'] }
};
const meta = {
	name: 'Dry Gulch',
	bootlegger: ['Own rule.', 'Nobody whispers.'],
	specialRules: scriptRuleFiles([own])
};

describe('rulesFromScripts', () => {
	it('lists the script’s own lines, then its rule files', () => {
		const [text, file] = rulesFromScripts([meta], BOTC, ['Nobody whispers.']);
		expect([text.id, text.setup.text]).toEqual([SCRIPT_TEXT, ['Own rule.']]);
		expect(file).toEqual(own);
	});

	it('lists a rule two towns’ scripts share once, and nothing for a plain script', () => {
		expect(rulesFromScripts([meta, meta], BOTC)).toHaveLength(2);
		expect(rulesFromScripts([{ name: 'Plain' }, undefined], BOTC)).toEqual([]);
	});

	it('is the script’s copy of a rule the app has too, its switches as the script set them', () => {
		const rule = SPECIAL_RULES.find((r) => r.switches);
		if (!rule?.switches) throw new Error('a rule has a switch');
		const key = `${rule.id}:${rule.switches[0].id}`;
		const carried = withDefaults(rule, { [key]: true });
		const metas = [{ name: 'x', specialRules: scriptRuleFiles([carried]) }];
		const brought = rulesFromScripts(metas, BOTC);
		expect(brought.map((r) => r.id)).toEqual([rule.id]);
		expect(defaultsOf(brought)[key]).toBe(true);
	});
});

describe('broughtOn', () => {
	const brought = rulesFromScripts([meta], BOTC);
	const key = rulesKey(['Dry Gulch'], brought);

	it('is every rule until one is switched off, and only for that script', () => {
		expect(broughtOn(brought, key, undefined)).toEqual([SCRIPT_TEXT, 'quiet-days']);
		const off = { key, ids: ['quiet-days'] };
		expect(broughtOn(brought, key, off)).toEqual([SCRIPT_TEXT]);
		expect(broughtOn(brought, rulesKey(['Other'], brought), off)).toHaveLength(2);
	});
});
