import { describe, expect, it } from 'vitest';
import { DEFAULT_STYLES, knownStyles, STYLE_PARTS, THEME_STYLES } from './styles.ts';

describe('theme styles', () => {
	it('starts each part with its default', () => {
		for (const part of STYLE_PARTS) expect(THEME_STYLES[part][0]).toBe(DEFAULT_STYLES[part]);
	});

	it('keeps the names it knows and leaves out the rest', () => {
		expect(knownStyles({ buttons: 'pill', tabs: 'gone', headings: 3, colors: 'red' })).toEqual({
			buttons: 'pill'
		});
		expect(knownStyles(null)).toEqual({});
	});

	// Files are read by every later build: a name never changes and none is dropped.
	it('keeps the names files use', () => {
		expect(THEME_STYLES).toEqual({
			buttons: ['raised', 'plate', 'pill'],
			tabs: ['soft', 'folder', 'filled'],
			headings: ['plain', 'ruled', 'band']
		});
	});
});
