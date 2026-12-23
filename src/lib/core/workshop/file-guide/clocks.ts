/** The nomination clock: a creator's own pictures for the vote's clock. */
import {
	CLOCK_FORMAT,
	CLOCK_KIND,
	DEFAULT_CLOCK_COLORS,
	HAND_WIDTH,
	MAX_CLOCK_ABOUT,
	MAX_CLOCK_AUTHOR,
	MAX_CLOCK_CHARS,
	MAX_CLOCK_NAME,
	type ClockFile,
	type ClockHandPicture
} from '#lib/core/nomination-clock/clock-file.ts';
import {
	aboutRow,
	authorRow,
	DOT,
	formatRow,
	ID_ROW,
	kindRow,
	nameRow,
	one,
	rows,
	type FileGuide
} from './guide.ts';

export const NOMINATION_CLOCK_GUIDE: FileGuide = {
	about: 'The clock in the middle of the board while the town votes on a nomination.',
	notes: [
		'The app writes the count on the face, and draws a mark round its edge for each player and the hands that are up, so every clock reads the same.',
		'The file holds its own pictures, each as data:image/…;base64,… One that links to them is refused.',
		'New nomination clock in the Library makes this file from two pictures, and finds the hand’s ends by itself.'
	],
	limits: [
		{ name: 'Pictures', value: 'PNG, JPEG or WebP, 1024 pixels a side at most' },
		{ name: 'File', value: `${MAX_CLOCK_CHARS.toLocaleString('en')} characters at most` }
	],
	objects: [
		one(
			'',
			'The clock itself.',
			rows<ClockFile>({
				kind: kindRow(CLOCK_KIND),
				format: formatRow(CLOCK_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_CLOCK_NAME),
				author: authorRow(MAX_CLOCK_AUTHOR),
				about: aboutRow(MAX_CLOCK_ABOUT),
				face: { type: 'picture', about: 'The clock’s face, square. It is shown as a circle.' },
				hand: { type: 'object', about: 'The hand, which turns to each player.' },
				colors: { type: 'object of colours', about: 'What the app writes on the face in.' },
				ticks: {
					type: 'true',
					optional: true,
					about: 'The hand snaps from player to player. Left out, it glides.'
				}
			})
		),
		one(
			'hand',
			'The hand, pointing right. Its middle stretches to reach each seat, and its ends keep their shape.',
			rows<ClockHandPicture>({
				picture: { type: 'picture', about: 'The hand, with no empty space round it.' },
				base: {
					type: 'whole number',
					about: 'How many pixels at its start, on the left, never stretch.'
				},
				tip: {
					type: 'whole number',
					about:
						'How many pixels at its tip, on the right, never stretch. With base, less than the picture’s width.'
				},
				width: {
					type: `${HAND_WIDTH.min} to ${HAND_WIDTH.max}`,
					about: 'How thick the hand is drawn.'
				}
			})
		),
		one(
			'colors',
			'The three colours, each written as #rrggbb.',
			rows<ClockFile['colors']>({
				numbers: { type: 'colour', about: 'The count.' },
				marks: { type: 'colour', about: 'Each player’s mark round the edge.' },
				counted: { type: 'colour', about: 'The mark of a player whose vote is counted.' }
			})
		)
	],
	example: {
		kind: CLOCK_KIND,
		format: CLOCK_FORMAT,
		id: 'full-moon',
		name: 'Full moon',
		face: DOT,
		hand: { picture: DOT, base: 0, tip: 0, width: HAND_WIDTH.default },
		colors: { ...DEFAULT_CLOCK_COLORS }
	}
};
