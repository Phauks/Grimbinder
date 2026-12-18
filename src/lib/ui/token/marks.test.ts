import { describe, expect, it } from 'vitest';
import { describeMarks } from './marks.ts';

describe('describeMarks', () => {
	it('reads the marks out', () => {
		expect(describeMarks({ firstNight: true, otherNight: false, reminders: 1 })).toBe(
			'wakes on the first night, 1 reminder token'
		);
	});
});
