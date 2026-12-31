import { expect, it } from 'vitest';
import { isSlug, slugOf } from './slug.ts';

it('spells a name for an address, numbered when it is taken', () => {
	expect(slugOf('Tables & Dice: it’s café time!', [], 'none')).toBe('tables-dice-its-cafe-time');
	expect(slugOf('Hello', ['hello', 'hello-2'], 'none')).toBe('hello-3');
	expect(slugOf('你好', [], 'none')).toBe('none');
	expect(isSlug(slugOf('a'.repeat(200), ['a'.repeat(60)], 'none'))).toBe(true);
	expect(['', '-a', 'A', 'a--b', '../a'].some(isSlug)).toBe(false);
});
