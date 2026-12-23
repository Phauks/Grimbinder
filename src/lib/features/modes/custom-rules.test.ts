import { afterEach, describe, expect, it } from 'vitest';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { customRules, findRule } from './custom-rules.svelte.ts';
import { showsOwnWording } from './own-wording.svelte.ts';

const rule = SPECIAL_RULES[0]!;

afterEach(() => {
	for (const { id } of customRules.list) customRules.remove(id);
});

describe('special rules on this device', () => {
	it('start with none: the app ships no rules of its own', () => {
		expect(customRules.list).toEqual([]);
		expect(findRule(rule.id)).toBeUndefined();
	});

	it('keep a rule from the Workshop, in its own words, until it is deleted', () => {
		expect(customRules.add(rule).ok).toBe(true);
		expect(findRule(rule.id)).toEqual(rule);
		expect(showsOwnWording(rule)).toBe(true);
		customRules.remove(rule.id);
		expect(findRule(rule.id)).toBeUndefined();
	});

	it('are listed A to Z, however they were added', () => {
		for (const added of SPECIAL_RULES.toReversed()) customRules.add(added);
		const names = customRules.list.map((r) => r.name);
		expect(names[0]).toBe('+1');
		expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b)));
	});
});
