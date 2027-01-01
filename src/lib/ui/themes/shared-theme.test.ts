import { describe, expect, it } from 'vitest';
import harbour from '#lib/core/themes/harbour.fixture.json' with { type: 'json' };
import { styleTokens, THEME_COLORS, themeClashes } from '#lib/core/themes/theme-colors.ts';
import { readThemeFile, type ThemeFile } from '#lib/core/themes/theme-file.ts';
import { parsePreferences, resolveStyles } from '#lib/ui/preferences.ts';
import { COLOR_TOKENS } from './colors.ts';
import { THEMES } from './registry.ts';
import { shownColors, themeOfFile } from './shared-theme.ts';

const file = harbour as ThemeFile;

describe('a shared theme', () => {
	it('names exactly the colours Settings lets a person change', () => {
		expect(Object.values(THEME_COLORS).sort()).toEqual([...COLOR_TOKENS].sort());
	});

	it('is drawn in its colours, font and icons', () => {
		const theme = themeOfFile(file);
		expect(theme).toMatchObject({ id: 'library:harbour', name: 'Harbour', colorScheme: 'dark' });
		expect(theme.tokens['--surface']).toBe(file.colors.background);
		expect(theme.fonts.body).toBe('andika');
		expect(theme.iconSet).toBe('ph-bold');
		expect(shownColors(theme, {})).toEqual(file.colors);
	});

	it("uses the app's own font and icons for ones this build doesn't have", () => {
		const theme = themeOfFile({ ...file, font: 'gone', icons: 'gone', tabs: 'gone' });
		expect(theme.fonts.body).toBe('atkinson-hyperlegible-next');
		expect(theme.iconSet).toBe('ph-regular');
		expect(theme.styles).toEqual({});
	});

	it('is drawn in the styles it names, under any a person picked', () => {
		const theme = themeOfFile({ ...file, buttons: 'pill', headings: 'band' });
		expect(resolveStyles(parsePreferences({}), theme)).toEqual({
			buttons: 'pill',
			tabs: 'soft',
			headings: 'band'
		});
		const own = parsePreferences({ styles: { buttons: 'raised', tabs: 'nope' } });
		expect(own.styles).toEqual({ buttons: 'raised' });
		expect(resolveStyles(own, theme)).toMatchObject({ buttons: 'raised', headings: 'band' });
	});

	it('brings its book, in a look this build has', () => {
		expect(themeOfFile(file).book).toBeUndefined();
		expect(themeOfFile({ ...file, book: { look: 'green', line: '#c0c0c0' } }).book).toEqual({
			look: 'green',
			colors: { line: '#c0c0c0' }
		});
		expect(themeOfFile({ ...file, book: { look: 'vellum' } }).book?.look).toBe('oxblood');
	});

	it('sets a title-only font on titles alone', () => {
		const theme = themeOfFile({ ...file, font: 'cinzel' });
		expect(theme.fonts.heading).toBe('cinzel');
		expect(theme.fonts.body).toBe('atkinson-hyperlegible-next');
	});

	// Save theme starts from any of the app's own.
	it.each(THEMES.map((theme) => [theme.id, theme] as const))('can be saved from %s', (_, theme) => {
		const colors = shownColors(theme, { '--focus': '#ffffff' });
		expect(themeClashes(colors)).toEqual([]);
		// Every style reads in it as drawn, with no colour of its own.
		expect(styleTokens(colors)).toEqual({});
		const read = readThemeFile({ ...file, colors });
		expect(read.ok).toBe(true);
		if (read.ok) expect(themeOfFile(read.theme).colorScheme).toBe(theme.colorScheme);
	});

	it('stays the choice where the Library may not have it yet', () => {
		expect(parsePreferences({ themeId: 'library:harbour' }).themeId).toBe('library:harbour');
		expect(parsePreferences({ themeId: 'library:Bad Id' }).themeId).toBe('grimoire');
	});
});
