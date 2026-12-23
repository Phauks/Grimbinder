import { afterEach, describe, expect, it } from 'vitest';
import { SPECIAL_RULES } from '#lib/core/modes/index.ts';
import { allRules, builtInRules, customRules, findRule } from './custom-rules.svelte.ts';
import { showsOwnWording } from './own-wording.svelte.ts';

const own = { ...SPECIAL_RULES[0]!, about: 'As the Workshop has it.' };

afterEach(() => customRules.remove(own.id));

describe('a rule added with a built-in rule’s id', () => {
	it('takes its place, once in every list, and shows its own words', () => {
		expect(customRules.add(own).ok).toBe(true);
		expect(findRule(own.id)?.about).toBe(own.about);
		expect(builtInRules().some((r) => r.id === own.id)).toBe(false);
		expect(allRules().filter((r) => r.id === own.id)).toHaveLength(1);
		expect(showsOwnWording(own)).toBe(true);
	});

	it('gives the place back when it is deleted', () => {
		customRules.add(own);
		customRules.remove(own.id);
		expect(findRule(own.id)).toEqual(SPECIAL_RULES[0]);
		expect(builtInRules()).toEqual(SPECIAL_RULES);
		expect(showsOwnWording(SPECIAL_RULES[0]!)).toBe(false);
	});
});
