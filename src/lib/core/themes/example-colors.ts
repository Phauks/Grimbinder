/** A whole theme's colours, for the File guide's example. */
import type { ThemeBook } from './book-looks.ts';
import type { ThemeColors } from './theme-colors.ts';

export const EXAMPLE_COLORS: ThemeColors = {
	background: '#0c1a22',
	glow: '#14303d',
	panel: '#12262f',
	selected: '#1d3b48',
	text: '#e6eef0',
	mutedText: '#a9bcc2',
	heading: '#f0d9a0',
	main: '#f0c060',
	onMain: '#1a1204',
	focus: '#ffe08a',
	button: '#1b3541',
	onButton: '#e6eef0',
	traveller: '#d6b3ff',
	onTraveller: '#1a0d2b',
	tokenRim: '#c9a86a',
	flower: '#f2b84b',
	flowerCentre: '#5a2d0c',
	sheet: '#f4ecd8',
	onSheet: '#22180c',
	onSheetMuted: '#5a4a34'
};

/** And its book: a look, and one colour changed in it. */
export const EXAMPLE_BOOK: ThemeBook = { look: 'midnight', cover: '#1c3a4a' };
