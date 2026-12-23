import { describe, expect, it } from 'vitest';
import { lacksGlow } from './check-more-glow.ts';

const styled = (css: string, tag = '<div class="list">') =>
	`${tag}</div>\n<style>\n${css}\n</style>`;

describe('a box that scrolls up and down has its glowing line', () => {
	it('finds each way of writing the style', () => {
		for (const css of [
			'overflow-y: auto;',
			'overflow: auto;',
			'overflow: hidden auto;',
			'overflow-y: scroll }'
		])
			expect(lacksGlow(styled(`.list { ${css}`))).toBe(true);
	});
	it('leaves sideways rows, other styles and comments alone', () => {
		for (const css of ['overflow-x: auto;', 'overflow: hidden;', '/* overflow-y: auto; */'])
			expect(lacksGlow(styled(`.list { ${css} }`))).toBe(false);
	});
	it('is content once the line is attached', () => {
		expect(
			lacksGlow(styled('.list { overflow-y: auto; }', '<div class="list" {@attach moreGlow}>'))
		).toBe(false);
	});
});
