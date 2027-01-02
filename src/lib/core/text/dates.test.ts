import { expect, it } from 'vitest';
import { DATE_SHAPES, utcText, type DateShape } from './dates.ts';

const AT = Date.UTC(2027, 0, 8, 19, 30);
const text = (shape: DateShape) =>
	new Intl.DateTimeFormat('en', { ...DATE_SHAPES[shape], timeZone: 'UTC' })
		.format(AT)
		.replace(/\s/g, ' ');

it('writes the month in full, except on a chart and a chat line', () => {
	for (const shape of Object.keys(DATE_SHAPES) as DateShape[])
		if (shape !== 'time')
			expect(text(shape), shape).toMatch(/^(chart|chat)/.test(shape) ? /Jan\b/ : /January/);
	expect(text('day')).toBe('January 8, 2027');
	expect(text('weekdayTime')).toBe('Fri, January 8 at 7:30 PM');
});

it('says an email’s time is UTC', () => {
	expect(utcText(AT).replace(/\s/g, ' ')).toBe('January 8, 2027 at 7:30 PM UTC');
});
