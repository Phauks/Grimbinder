import { describe, expect, it } from 'vitest';
import { BOOK_LOOKS, BOOK_PARTS, knownBookColors, type OwnBookColors } from './book-looks.ts';
import { bookClashes, ownBookStyles } from './book-styles.ts';
import { contrastRatio, parseHex } from './contrast.ts';
import { mix } from './theme-colors.ts';

// Trevor (2027-01-01) picked "Looks plus your own colours": any colour can be set, and what goes
// with it follows, so words on the leather, the ribbons and the page's edges can always be read.

const at = (look: Record<string, string>, name: string) => look[name];
const COVERS = [
	'#000000',
	'#ffffff',
	'#f5d9e6',
	'#7a7a7a',
	'#808080',
	'#c0392b',
	'#ffd700',
	'#123a4c'
];

const LEATHER = [
	['tray', '--label-ink', '--label-paper'],
	['tray', '--on-surface', '--surface'],
	['tray', '--on-surface-muted', '--surface'],
	['tray', '--on-surface-muted', '--leather-colour'],
	['tray', '--on-surface', '--leather-strap'],
	['tray', '--on-surface', '--surface-selected'],
	['tray', '--on-leather-brass', '--leather-brass'],
	['tray', '--on-leather-brass', '--leather-brass-low'],
	['frame', '--frame-ink', '--frame-key'],
	['frame', '--frame-ink', '--frame-key-on'],
	['frame', '--frame-ink', '--frame-leather'],
	['frame', '--frame-ink-muted', '--frame-key'],
	['frame', '--frame-gold', '--frame-key'],
	['frame', '--frame-gold', '--frame-key-on'],
	['frame', '--frame-foot-ink', '--frame-foot'],
	['frame', '--frame-page-ink', '--frame-page']
] as const;
const TABS = ['--book-tab-1', '--book-tab-2', '--book-tab-3', '--book-tab-on-cover'];

describe.each(BOOK_LOOKS)('the look %s in your own colours', (look) => {
	it('is as it comes with none', () => {
		expect(ownBookStyles(look, {})).toEqual(ownBookStyles(look));
		expect(bookClashes(look, {})).toEqual([]);
	});

	it('can be read on the leather whatever the cover, its line and the ribbons', () => {
		for (const cover of COVERS)
			for (const own of [{ cover }, { cover, line: cover }, { line: cover }] as OwnBookColors[]) {
				const styles = ownBookStyles(look, { ...own, ribbon1: cover, ribbon2: '#ffe08a' });
				const said = JSON.stringify(own);
				for (const [part, ink, behind] of LEATHER)
					expect(
						contrastRatio(at(styles[part], ink), at(styles[part], behind)),
						`${said}: ${ink} on ${behind}`
					).toBeGreaterThanOrEqual(4.5);
				for (const tab of TABS)
					expect(
						contrastRatio(at(styles.book, `${tab}-ink`), at(styles.book, tab)),
						`${said}: ${tab}`
					).toBeGreaterThanOrEqual(4.5);
			}
	});

	it('shows each colour just as it was set', () => {
		const own = {
			cover: '#123a4c',
			line: '#c0c0c0',
			page: '#f0f4f5',
			ink: '#10202a',
			heading: '#7a2a5a',
			ribbon1: '#335577',
			ribbon2: '#557733',
			ribbon3: '#773355'
		};
		const { page, book, tray, frame } = ownBookStyles(look, own);
		expect(at(book, '--book-cover')).toBe(own.cover);
		expect(at(tray, '--leather-colour')).toBe(own.cover);
		expect(at(frame, '--frame-leather')).toBe(own.cover);
		expect(at(frame, '--frame-line')).toBe(own.line);
		expect(at(page, '--surface')).toBe(own.page);
		expect(at(frame, '--frame-page')).toBe(own.page);
		expect(at(page, '--on-surface')).toBe(own.ink);
		expect(at(page, '--heading')).toBe(own.heading);
		expect(TABS.slice(0, 3).map((tab) => at(book, tab))).toEqual([
			own.ribbon1,
			own.ribbon2,
			own.ribbon3
		]);
		expect(bookClashes(look, own)).toEqual([]);
	});

	it('leaves the page alone when only the leather changes, and the other way round', () => {
		const plain = ownBookStyles(look);
		expect(ownBookStyles(look, { cover: '#123a4c' }).page).toEqual(plain.page);
		const paper = ownBookStyles(look, { page: plain.scheme === 'dark' ? '#20242a' : '#f4f4f4' });
		expect(paper.tray).toMatchObject({ '--surface': at(plain.tray, '--surface') });
		expect(at(paper.frame, '--frame-key')).toBe(at(plain.frame, '--frame-key'));
	});
});

describe("a book's own colours", () => {
	it('turns to dark paper and back with the page and its ink', () => {
		const night = { page: '#1c2024', ink: '#f0ead8', heading: '#e0b765' };
		expect(ownBookStyles('oxblood', night).scheme).toBe('dark');
		expect(bookClashes('oxblood', night)).toEqual([]);
		const day = { page: '#f4efe2', ink: '#221a14', heading: '#5a3010' };
		expect(ownBookStyles('black', day).scheme).toBe('light');
		expect(bookClashes('black', day)).toEqual([]);
	});

	it('says which words can not be read', () => {
		const faint = bookClashes('oxblood', { ink: '#b8a890' });
		expect(faint).toContainEqual(
			expect.objectContaining({ text: '--on-surface', background: '--surface' })
		);
		expect(bookClashes('oxblood', { heading: '#e8d8a8' }).map(({ text }) => text)).toContain(
			'--heading'
		);
	});

	it("keeps a ribbon's rim clear of any cover", () => {
		for (const cover of COVERS) {
			const { book } = ownBookStyles('saddle', { cover });
			const [red, green, blue, share] = at(book, '--book-rim')
				.match(/[\d.]+/g)!
				.map(Number);
			const hex = `#${[red, green, blue].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
			expect(parseHex(hex)).toEqual([red, green, blue]);
			for (const tab of TABS)
				expect(contrastRatio(mix(at(book, tab), hex, share), cover), cover).toBeGreaterThan(2.9);
		}
	});

	it('takes only known names and plain hex colours', () => {
		expect(
			knownBookColors({ cover: '#ABCDEF', page: 'red', ink: 'url(x)', spine: '#000000' })
		).toEqual({ cover: '#abcdef' });
		expect(knownBookColors('no')).toEqual({});
	});

	// Files are read by every later build: a name never changes and none is dropped.
	it('keeps the names files use', () => {
		expect(Object.keys(BOOK_PARTS)).toEqual(['oxblood', 'saddle', 'green', 'midnight', 'black']);
	});
});
