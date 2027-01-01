import { describe, expect, it } from 'vitest';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import { fitsKind } from '#lib/core/workshop/workshop.ts';
import harbour from './harbour.fixture.json' with { type: 'json' };
import { FIXED_COLORS } from './team-colors.ts';
import {
	styleTokens,
	THEME_COLORS,
	themeClashes,
	themeScheme,
	themeTokens
} from './theme-colors.ts';
import { isThemeFile, readThemeFile } from './theme-file.ts';
import { contrastRatio } from './contrast.ts';
import { EDGE_PAIRS } from './tokens.test-support.ts';
import { SEMANTIC_TOKENS } from './tokens.ts';

// Trevor (2026-12-22) picked "Themes first, styles later": a theme's colours, font and icons
// are shared; it holds only hex colours and names from the app's own lists.

const withColors = (colors: Record<string, unknown>) => ({
	...harbour,
	colors: { ...harbour.colors, ...colors }
});

describe('theme files', () => {
	it('reads a theme, whole', () => {
		expect(isThemeFile(harbour)).toBe(true);
		expect(readThemeFile(harbour)).toEqual({ ok: true, theme: harbour });
		expect(fitsKind('theme', harbour)).toBe(true);
	});

	it('says what is wrong with a file', () => {
		expect(readThemeFile({ kind: 'laurel' })).toEqual({ ok: false, problem: 'not-theme' });
		expect(readThemeFile({ ...harbour, format: 2 })).toMatchObject({ problem: 'other-format' });
		expect(readThemeFile({ ...harbour, id: 'Bad Id' })).toMatchObject({ problem: 'no-id' });
		expect(readThemeFile({ ...harbour, name: ' ' })).toMatchObject({ problem: 'no-name' });
		expect(readThemeFile({ ...harbour, name: 'x'.repeat(61) })).toMatchObject({
			problem: 'too-long',
			where: 'name'
		});
		expect(readThemeFile({ ...harbour, about: 4 })).toMatchObject({ where: 'about' });
	});

	it('needs every colour, each a six-digit hex and nothing else', () => {
		for (const value of [
			undefined,
			'red',
			'#fff',
			'url(https://example.com/x)',
			'#123456; background: url(x)',
			'var(--evil)'
		]) {
			expect(readThemeFile(withColors({ glow: value })), String(value)).toEqual({
				ok: false,
				problem: 'bad-color',
				where: 'colors.glow'
			});
		}
	});

	it('takes only a name for its font and icons, never CSS', () => {
		expect(readThemeFile({ ...harbour, font: "Arial'; } body {" })).toMatchObject({
			problem: 'bad-choice',
			where: 'font'
		});
	});

	it('takes names for its button, tab and heading styles', () => {
		const styled = { ...harbour, buttons: 'pill', tabs: 'folder', headings: 'band' };
		expect(readThemeFile(styled)).toEqual({ ok: true, theme: styled });
		// One a later build adds is kept; this build draws its own default for it.
		expect(readThemeFile({ ...harbour, buttons: 'glass' })).toMatchObject({ ok: true });
		expect(readThemeFile({ ...harbour, tabs: 'x; } body {' })).toMatchObject({
			problem: 'bad-choice',
			where: 'tabs'
		});
	});

	it('takes a look and colours for its book, and nothing else there', () => {
		const book = { look: 'midnight', cover: '#1c3a4a' };
		expect(readThemeFile({ ...harbour, book: { ...book, css: 'x' } })).toEqual({
			ok: true,
			theme: { ...harbour, book }
		});
		// A look a later build adds is kept; this build draws the first instead.
		expect(readThemeFile({ ...harbour, book: { look: 'vellum' } })).toMatchObject({ ok: true });
		expect(readThemeFile({ ...harbour, book: { look: 'x; }' } })).toMatchObject({
			problem: 'bad-choice',
			where: 'book.look'
		});
		expect(readThemeFile({ ...harbour, book: { ribbon2: 'url(x)' } })).toMatchObject({
			problem: 'bad-color',
			where: 'book.ribbon2'
		});
	});

	it("refuses a book whose words can't be read", () => {
		const read = readThemeFile({ ...harbour, book: { ink: '#d8c8a8' } });
		expect(read).toMatchObject({ ok: false, problem: 'low-contrast' });
	});

	it('leaves out anything it does not know', () => {
		const read = readThemeFile({
			...withColors({ evil: '#00ff00', '--evil': '#00ff00' }),
			css: 'body { display: none }'
		});
		expect(read).toEqual({ ok: true, theme: harbour });
	});

	it('refuses a theme whose text can not be read, and names the pairs', () => {
		const read = readThemeFile(withColors({ text: '#16303c', heading: '#16303c' }));
		expect(read).toMatchObject({ ok: false, problem: 'low-contrast' });
		if (!read.ok) {
			expect(read.clashes).toContainEqual(
				expect.objectContaining({ text: '--on-surface', background: '--surface' })
			);
		}
		const checked = checkSharedFile('theme', withColors({ mutedText: '#24404c' }), {} as GameData);
		expect(checked.ok).toBe(false);
		if (!checked.ok)
			expect(checked.issues[0]).toMatch(/on-surface-muted on surface is .*under 4.5:1/);
	});
});

describe("a theme's other colours", () => {
	const colors = harbour.colors;

	it('sets every colour the app has, the team colours as they always are', () => {
		const tokens = themeTokens(colors);
		for (const token of SEMANTIC_TOKENS) expect(tokens[token], token).toBeTruthy();
		expect(tokens).toMatchObject(FIXED_COLORS);
		expect(tokens['--accent']).toBe(colors.main);
	});

	// Every colour but the ones the file sets follows from them, so nobody has to know them.
	it('keeps edges, danger and file views readable whatever the hue of the buttons', () => {
		for (const button of ['#1f4a5c', '#4a1f5c', '#5c4a1f', '#101010', '#334433']) {
			const changed = { ...colors, button, onButton: '#ffffff' };
			expect(themeClashes(changed), button).toEqual([]);
			const tokens = themeTokens(changed);
			for (const [edge, ground] of EDGE_PAIRS)
				expect(contrastRatio(tokens[edge], tokens[ground]), edge).toBeGreaterThanOrEqual(3);
		}
	});

	// Grimoire's cream sheet and a lighter chosen row leave no edge at 3:1 on both.
	it('takes the nearest edge there is, and never refuses a theme for one', () => {
		const near = { ...colors, sheet: '#b0a68f', onSheet: '#000000', onSheetMuted: '#101010' };
		expect(themeClashes(near)).toEqual([]);
		const tokens = themeTokens(near);
		expect(contrastRatio(tokens['--button-edge'], tokens['--surface'])).toBeGreaterThan(2);
	});

	it('keeps the band and pill styles readable, changing nothing where they already are', () => {
		expect(styleTokens(colors)).toEqual({});
		// Text only just readable: a wash of itself behind it would take it under.
		const near = { ...colors, panel: '#333333', selected: '#555555', text: '#9f9f9f' };
		const faint = { ...near, heading: '#8f8f8f' };
		const styled = styleTokens(faint);
		expect(styled['--heading-on-band']).toBe(near.text);
		expect(contrastRatio(near.text, styled['--button-pill'])).toBeGreaterThanOrEqual(4.5);
	});

	it('knows a light theme from a dark one', () => {
		expect(themeScheme(colors)).toBe('dark');
		expect(themeScheme({ ...colors, background: colors.text, text: colors.background })).toBe(
			'light'
		);
	});

	// Files are read by every later build: a name never changes and none is dropped.
	it('keeps the names files use', () => {
		expect(Object.keys(THEME_COLORS)).toEqual(Object.keys(harbour.colors));
	});
});
