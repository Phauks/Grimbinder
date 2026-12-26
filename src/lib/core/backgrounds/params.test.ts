import { expect, it } from 'vitest';
import { formatParam, range, type RangeParam } from './params.ts';

it('writes slider values in words people read', () => {
	const param = (unit: RangeParam['unit']) => range('x', 'X', 0, [0, 10, 1], unit);
	expect(formatParam(param('percent'), 0.5)).toBe('50%');
	expect(formatParam(param('count'), 3)).toBe('3');
	expect(formatParam(param('perMinute'), 0)).toBe('None');
	expect(formatParam(param('times'), 1.5)).toBe('1.50×');
});
