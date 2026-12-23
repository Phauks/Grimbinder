import { describe, expect, it } from 'vitest';
import { describeMarks } from './marks.ts';

describe('describeMarks', () => {
	it('reads the marks out', () => {
		expect(describeMarks({ firstNight: true, otherNight: true })).toBe(
			'wakes on the first night, wakes on other nights'
		);
	});
});
