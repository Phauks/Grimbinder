import { describe, expect, it } from 'vitest';
import { ICON_SETS, ICON_SLOTS, isIconChoice, type IconSlot } from '#lib/ui/icons/catalogue.ts';
import { readFileSync } from 'node:fs';
import {
	contrastRatio,
	parseHex,
	relativeLuminance,
	resolveToken
} from '#lib/core/themes/contrast.ts';
import { daylight } from './daylight/theme.ts';
import { grimoire } from './grimoire/theme.ts';
import { lookOf } from './ledger/theme.ts';
import { THEMES } from './registry.ts';
import type { Theme } from './types.ts';
import { BOOK_LOOKS } from '#lib/core/themes/book-looks.ts';
import { FIXED_COLORS } from '#lib/core/themes/team-colors.ts';
import { EDGE_PAIRS } from '#lib/core/themes/tokens.test-support.ts';
import { SEMANTIC_TOKENS, TEXT_PAIRS } from '#lib/core/themes/tokens.ts';

const components = readFileSync('src/lib/ui/tokens/components.css', 'utf8');

const at = (look: Record<string, string>, name: string) => look[name];

describe.each(BOOK_LOOKS)("the book's look %s", (id) => {
	const { scheme, page, book, tray, frame } = lookOf(id);

	it("is its page's own ink on its own paper", () => {
		const [ink, paper] = ['--on-surface', '--surface'].map((name) =>
			relativeLuminance(parseHex(at(page, name)))
		);
		expect(ink > paper ? 'dark' : 'light').toBe(scheme);
	});

	it.each(['--book-tab-1', '--book-tab-2', '--book-tab-3', '--book-tab-on-cover'])(
		"its ribbons' words can be read on %s",
		(tab) =>
			expect(contrastRatio(at(book, `${tab}-ink`), at(book, tab))).toBeGreaterThanOrEqual(4.5)
	);

	it.each(['--book-tab-on-cover', '--book-tab-2', '--book-tab-3'])(
		"a ribbon's rim stands out from the cover on %s",
		(tab) => {
			const [red, green, blue, share] = at(book, '--book-rim')
				.match(/[\d.]+/g)!
				.map(Number);
			const rim = parseHex(at(book, tab)).map((part, i) =>
				Math.round(part * (1 - share) + [red, green, blue][i] * share)
			);
			const hex = `#${rim.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
			expect(contrastRatio(hex, at(book, '--book-cover'))).toBeGreaterThanOrEqual(3);
		}
	);

	it.each([
		['--label-ink', '--label-paper'],
		['--on-surface', '--surface'],
		['--on-surface-muted', '--surface'],
		['--on-button', '--button'],
		['--on-surface-muted', '--leather-colour'],
		['--on-surface', '--leather-strap'],
		['--on-leather-brass', '--leather-brass-low']
	])("the reminder tray's %s can be read on %s", (ink, behind) => {
		expect(contrastRatio(at(tray, ink), at(tray, behind))).toBeGreaterThanOrEqual(4.5);
	});

	it.each([
		['--frame-ink', '--frame-key'],
		['--frame-ink-muted', '--frame-key'],
		['--frame-gold', '--frame-key'],
		['--frame-gold', '--frame-key-on'],
		['--frame-foot-ink', '--frame-foot'],
		['--frame-page-ink', '--frame-page'],
		['--frame-ink', '--frame-leather']
	])("the screen's %s can be read on %s", (ink, behind) => {
		expect(contrastRatio(at(frame, ink), at(frame, behind))).toBeGreaterThanOrEqual(4.5);
	});

	it.each(['--frame-key', '--frame-leather', '--frame-foot'])(
		'its tooled line stands out from %s',
		(behind) =>
			expect(contrastRatio(at(frame, '--frame-line'), at(frame, behind))).toBeGreaterThanOrEqual(3)
	);
});

describe('contrast helpers', () => {
	it('match the WCAG reference values', () => {
		expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 5);
		expect(contrastRatio('#777', '#fff')).toBeCloseTo(4.48, 2);
	});
});

// The game's sidebar is a page of its own colours in every theme, one for each look of the book.
const BOOKS = BOOK_LOOKS.map((id): Theme => {
	const { scheme, page, book } = lookOf(id);
	const under = scheme === 'dark' ? grimoire : daylight;
	return {
		...under,
		id: `book ${id}`,
		tokens: { ...under.tokens, ...page },
		components: { ...under.components, ...book }
	};
});
const LOOKS = [...THEMES, ...BOOKS];

describe.each(LOOKS.map((theme) => [theme.id, theme] as const))('theme %s', (_, theme) => {
	const table = { ...theme.palette, ...theme.tokens };

	it('defines every semantic token', () => {
		for (const token of SEMANTIC_TOKENS) expect(theme.tokens[token], token).toBeTruthy();
	});

	// The good blue and evil red are the same in every theme (Trevor, 2026-10-28).
	it('uses the fixed team colours', () => {
		for (const [token, color] of Object.entries(FIXED_COLORS)) {
			expect(resolveToken(token, table), token).toBe(color);
		}
		for (const token of Object.keys(FIXED_COLORS)) {
			expect(theme.components ?? {}, token).not.toHaveProperty(token);
		}
	});

	it.each(TEXT_PAIRS)('%s on %s reaches WCAG AA (4.5:1)', (text, background) => {
		const ratio = contrastRatio(resolveToken(text, table), resolveToken(background, table));
		expect(ratio).toBeGreaterThanOrEqual(4.5);
	});

	// Nothing of the book's is drawn on a sheet, which is the app's theme's.
	const edges = EDGE_PAIRS.filter(([, on]) => on !== '--sheet' || THEMES.includes(theme));
	it.each(edges)('%s against %s reaches 3:1 (non-text contrast)', (edge, background) => {
		const ratio = contrastRatio(resolveToken(edge, table), resolveToken(background, table));
		expect(ratio).toBeGreaterThanOrEqual(3);
	});

	// The corner's game info sits straight on the board (data-on-board, components.css).
	it('reads on the board, over its dimmed edges and over a background picture', () => {
		const own = theme.components ?? {};
		const colour = (token: string, otherwise: string) =>
			resolveToken(token in own ? token : otherwise, { ...table, ...own });
		const edge = `#${(own['--vignette-rgb'] ?? '0 0 0')
			.split(' ')
			.map((part) => Number(part).toString(16).padStart(2, '0'))
			.join('')}`;
		for (const [picture, plain] of [
			['--picture-heading', '--heading'],
			['--picture-ink', '--on-surface'],
			['--picture-ink-muted', '--on-surface-muted']
		] as const) {
			expect(contrastRatio(resolveToken(plain, table), edge), plain).toBeGreaterThanOrEqual(4.5);
			// Pictures are dimmed, and the text has a dark halo.
			const halo = colour('--picture-halo', '--surface');
			expect(contrastRatio(colour(picture, plain), halo), picture).toBeGreaterThanOrEqual(4.5);
		}
	});

	// Chat sits straight on the pane, as its other tabs do (Trevor, 2026-12-23), or on a page.
	it.each(['--surface-raised', '--surface'])('chat bubbles stand out and read on %s', (behind) => {
		const colour = (token: string) => resolveToken(token, table);
		const back = parseHex(colour(behind));
		const bubble = (name: string) => {
			if (theme.components?.[name as '--x']) return theme.components[name as '--x'];
			const mix = new RegExp(`${name}: color-mix\\(in srgb, var\\((--[\\w-]+)\\) (\\d+)%`).exec(
				components
			);
			const [ink, share] = [parseHex(colour(mix![1])), Number(mix![2]) / 100];
			const mixed = ink.map((part, i) => Math.round(part * share + back[i] * (1 - share)));
			return `#${mixed.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
		};
		const [theirs, own] = [bubble('--chat-bubble'), bubble('--chat-bubble-own')];
		for (const text of ['--on-surface', '--heading']) {
			expect(contrastRatio(colour(text), theirs), text).toBeGreaterThanOrEqual(4.5);
			expect(contrastRatio(colour(text), own), text).toBeGreaterThanOrEqual(4.5);
		}
		expect(contrastRatio(theirs, colour(behind))).toBeGreaterThan(1.15);
		expect(contrastRatio(own, theirs)).toBeGreaterThan(1.25);
	});

	it('maps icon slots only to bundled catalogue choices', () => {
		for (const [slot, id] of Object.entries(theme.icons)) {
			expect(isIconChoice(slot as IconSlot, id), `${slot} -> ${id}`).toBe(true);
		}
		expect(ICON_SETS.map((set) => set.id)).toContain(theme.iconSet);
		expect(Object.keys(theme.icons).every((slot) => slot in ICON_SLOTS)).toBe(true);
	});
});
