/** What the book of a game's screen is made of in each look, and the colours a person can set. */
type CssVariable = `--${string}`;

/** The looks the book of a game's screen comes in, in the order Theme shows them. */
export const BOOK_LOOKS = ['oxblood', 'saddle', 'green', 'midnight', 'black'] as const;
export type BookLook = (typeof BOOK_LOOKS)[number];

export const DEFAULT_BOOK_LOOK: BookLook = 'oxblood';

/**
 * The book's colours a person can change, over those of the look it starts from (Trevor,
 * 2027-01-01, picked "Looks plus your own colours"). A theme file names them too, so a name here
 * never changes.
 */
export const BOOK_COLORS = [
	'cover',
	'line',
	'page',
	'ink',
	'heading',
	'ribbon1',
	'ribbon2',
	'ribbon3'
] as const;
export type BookColor = (typeof BOOK_COLORS)[number];
/** Each as `#rrggbb`. */
export type BookColors = Record<BookColor, string>;
/** The ones a person or a theme changed. */
export type OwnBookColors = Partial<BookColors>;

/** The book a theme brings: a look, by its id, and the colours changed in it. */
export interface ThemeBook extends OwnBookColors {
	look?: string;
}

export const isBookLook = (raw: unknown): raw is BookLook =>
	(BOOK_LOOKS as readonly unknown[]).includes(raw);

/** The colours `raw` names, each `#rrggbb`; anything else in it is left out. */
export function knownBookColors(raw: unknown): OwnBookColors {
	const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const colors: OwnBookColors = {};
	for (const name of BOOK_COLORS) {
		const value = input[name];
		if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
			colors[name] = value.toLowerCase();
	}
	return colors;
}

/**
 * What each look of the book is made of (Trevor, 2027-01-01, picked "Looks plus your own
 * colours"): the covering and its colour, the paper, and three ribbons of one depth. `bookStyles`
 * (book-styles.ts) works the rest out, for the book and the leather round the screen together.
 *
 * Headings keep off the good team's blue and the evil team's red where they'd read as a team.
 */
export interface BookParts extends BookColors {
	/** Light ink on a dark page. */
	dark?: true;
	/** Flat where there are words: a button, one that is on, a phone's bar, the tray's fields. */
	key: string;
	keyOn: string;
	foot: string;
	field: string;
	/** Lettering on the cover, quieter lettering, and a title there. */
	letter: string;
	letterSoft: string;
	title: string;
	/** The night's and the day's one main press: its light, its foot and its edge. */
	brass: readonly [string, string, string];
	raised: string;
	picked: string;
	inkSoft: string;
	/** A main action, and what has the focus. */
	accent: string;
	edge: string;
	/** Ruled lines, the page's worn edge, and the leaves under it. */
	rule: string;
	wear: string;
	wearEdge: string;
	leaf: string;
	leafLine: string;
	bubble: string;
	bubbleOwn: string;
	/** The colour of a tab that stands straight on the cover. */
	ribbonOnCover: string;
	/** How much of the lettering's colour a ribbon's rim has, to stand out from the cover (3:1). */
	rim: number;
	/** Words on the main press; the field's colour unless set. */
	onBrass?: string;
	/** Words on a ribbon, first to third and on the cover; the lettering's colour unless set. */
	ribbonInks?: readonly [string, string, string, string];
	/** Words on a main action, and what reads on a page of an unusual colour. */
	onPaper?: Partial<Record<CssVariable, string>>;
	/** Set by hand where what is worked out isn't it. */
	exact?: Partial<Record<'page' | 'book' | 'tray' | 'frame', Record<CssVariable, string>>>;
}

const BRASS = ['#e6c277', '#cf9f4c', '#8a6a40'] as const;

/** Redder light on the first leather, and a brighter line, than its parts give. */
const OXBLOOD_LIGHT = {
	'--leather-light': 'rgb(255 205 160 / 0.28)',
	'--leather-shade': 'rgb(15 3 0 / 0.55)',
	'--leather-gold': 'rgb(222 176 92 / 0.72)'
} as const;

export const BOOK_PARTS: Record<BookLook, BookParts> = {
	// The old ledger (Trevor, 2026-12-31: "Start with A all the time").
	oxblood: {
		cover: '#6b2618',
		key: '#48140c',
		keyOn: '#7a2a1b',
		foot: '#5a1d12',
		field: '#2b0f09',
		line: '#c9973f',
		letter: '#fbeccb',
		letterSoft: '#e6cfa0',
		title: '#f2d9a0',
		brass: BRASS,
		page: '#f1e5c8',
		raised: '#e4d4ad',
		picked: '#dcc793',
		ink: '#2a1a10',
		inkSoft: '#5d4530',
		heading: '#6d1c12',
		// Red is for the evil team and danger (Trevor, 2026-12-22), so a main action is walnut.
		accent: '#5f3a14',
		edge: '#7a5c3c',
		rule: '#a5392a',
		wear: '#9a652a',
		wearEdge: '#6b3d14',
		leaf: '#d8c598',
		leafLine: '#8a6a40',
		bubble: '#fdf7e8',
		bubbleOwn: '#e2c795',
		ribbon1: '#80271e',
		ribbon2: '#4d5434',
		ribbon3: '#7f5529',
		ribbonOnCover: '#9a3a2c',
		rim: 0.45,
		exact: {
			page: { '--border': 'rgb(106 77 51 / 0.25)' },
			book: {
				...OXBLOOD_LIGHT,
				'--book-fold': 'rgb(74 42 20 / 0.5)',
				'--book-fold-soft': 'rgb(74 42 20 / 0.125)'
			},
			tray: {
				...OXBLOOD_LIGHT,
				'--leather-strap': '#5f3a1c',
				'--on-leather-brass': '#2a1208',
				'--leather-sheen': 'rgb(255 196 150 / 0.15)',
				'--leather-dusk': 'rgb(10 0 0 / 0.22)',
				'--surface-selected': '#5a2415',
				'--button-edge': '#b88434',
				'--button-ring': 'inset 0 0 0 1px #b88434',
				'--button-shade': '#150704',
				'--card-border': '1px solid #b88434'
			},
			frame: {
				'--frame-dusk': 'rgb(10 0 0 / 0.25)',
				'--frame-shade': OXBLOOD_LIGHT['--leather-shade'],
				'--frame-foot-ink': '#f0d9b4'
			}
		}
	},
	// Tan leather, worn by hands.
	saddle: {
		cover: '#58391f',
		key: '#3c2413',
		keyOn: '#6d4728',
		foot: '#4a2d17',
		field: '#2c1608',
		line: '#d8ab62',
		letter: '#fdf0d6',
		letterSoft: '#ecd6ae',
		title: '#f6dca6',
		brass: BRASS,
		page: '#f2e9d6',
		raised: '#e6d9be',
		picked: '#e2d0aa',
		ink: '#2b1d12',
		inkSoft: '#5f4a36',
		heading: '#6b3a12',
		accent: '#5f3a14',
		edge: '#7d6347',
		rule: '#9a6a35',
		wear: '#a9824f',
		wearEdge: '#7a5527',
		leaf: '#dfd2b4',
		leafLine: '#947a55',
		bubble: '#fffbf3',
		bubbleOwn: '#e3cfa6',
		ribbon1: '#3d4f5c',
		ribbon2: '#74402a',
		ribbon3: '#4f5833',
		ribbonOnCover: '#46596a',
		rim: 0.52
	},
	// Grained leather, as law books have.
	green: {
		cover: '#1b4332',
		key: '#0f2b20',
		keyOn: '#24573f',
		foot: '#15382a',
		field: '#0a1d16',
		line: '#c9a04e',
		letter: '#f5edd2',
		letterSoft: '#d9d3b0',
		title: '#efd898',
		brass: BRASS,
		page: '#efe7cc',
		raised: '#dfd5b3',
		picked: '#d6cba0',
		ink: '#1c2018',
		inkSoft: '#4c5140',
		heading: '#1b4a35',
		accent: '#1f4a36',
		edge: '#68694a',
		rule: '#2c6a4d',
		wear: '#8c8a4c',
		wearEdge: '#5f5c2b',
		leaf: '#dacfa6',
		leafLine: '#857a4e',
		bubble: '#fdf9ea',
		bubbleOwn: '#d9d5a6',
		ribbon1: '#6b2338',
		ribbon2: '#7a5520',
		ribbon3: '#2a5d4a',
		ribbonOnCover: '#7d2c43',
		rim: 0.45
	},
	// Bookbinder's cloth with a silver line, and a cool page.
	midnight: {
		cover: '#1e2840',
		key: '#121a2c',
		keyOn: '#33435f',
		foot: '#182136',
		field: '#0c1324',
		line: '#a9b6cb',
		letter: '#eef2f8',
		letterSoft: '#c9d2e0',
		title: '#dfe7f2',
		brass: ['#dbe2ec', '#b4c0d2', '#6d7c94'],
		page: '#e7eaee',
		raised: '#d6dbe2',
		picked: '#c7cfdb',
		ink: '#161d2b',
		inkSoft: '#46516a',
		heading: '#4c2f5e',
		accent: '#46305a',
		edge: '#66718a',
		rule: '#77558a',
		wear: '#8793a8',
		wearEdge: '#5b6880',
		leaf: '#cfd5dd',
		leafLine: '#7c8798',
		bubble: '#fbfcfd',
		bubbleOwn: '#d3cbe0',
		ribbon1: '#5c3a66',
		ribbon2: '#2c5c63',
		ribbon3: '#4b566c',
		ribbonOnCover: '#6a4575',
		rim: 0.45
	},
	// Black suede, and the one dark page.
	black: {
		dark: true,
		cover: '#1b1819',
		key: '#151214',
		keyOn: '#3d3538',
		foot: '#141112',
		field: '#0f0d0e',
		line: '#b48d4a',
		letter: '#f4e9d2',
		letterSoft: '#cfc3ab',
		title: '#ecd093',
		brass: ['#dcb667', '#b98d43', '#7a5f36'],
		page: '#332d2a',
		raised: '#433b37',
		picked: '#574b43',
		ink: '#f2e8d5',
		inkSoft: '#c8bba4',
		heading: '#ecc98a',
		accent: '#e0b765',
		edge: '#b9a584',
		rule: '#a07a3c',
		wear: '#0b0908',
		wearEdge: '#8d7757',
		leaf: '#4a423d',
		leafLine: '#171413',
		bubble: '#211c1a',
		bubbleOwn: '#5a4c3b',
		ribbon1: '#74281f',
		ribbon2: '#3f5046',
		ribbon3: '#6a4f24',
		ribbonOnCover: '#822f25',
		rim: 0.45
	}
};
