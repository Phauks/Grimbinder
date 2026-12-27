/**
 * The Character builder's fields cover every rule (M62): every character's rules fit
 * each part's field, so editing one in the builder loses nothing.
 */
import { describe, expect, it } from 'vitest';
import { testGameRules } from '#lib/core/testing/game-data.ts';
import * as PARTS from './index.ts';
import { uncovered, type FieldSpec } from '../field-spec.ts';

const fieldOf = (key: string): FieldSpec | undefined => PARTS[key as keyof typeof PARTS]?.field;

describe('rule fields', () => {
	it('every character’s rules fit the fields', () => {
		const misses: string[] = [];
		for (const [id, block] of testGameRules()) {
			for (const rules of [block, block.optionalRule ?? {}]) {
				for (const [key, value] of Object.entries(rules)) {
					if (key === 'optionalRule') continue;
					const field = fieldOf(key);
					if (!field) misses.push(`${id} ${key}: no fields`);
					else misses.push(...uncovered(field, value, `${id} ${key}`));
				}
			}
		}
		expect(misses).toEqual([]);
	});
});
