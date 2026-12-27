/** The nomination clock: a creator's own pictures for the vote's clock. */
import {
	CLOCK_FORMAT,
	CLOCK_KIND,
	CLOCK_RIMS,
	DEFAULT_CLOCK_COLORS,
	HAND_WIDTH,
	MAX_CLOCK_ABOUT,
	MAX_CLOCK_AUTHOR,
	MAX_CLOCK_NAME,
	MAX_CLOCK_SOUND_CHARS,
	type ClockExtras,
	type ClockFile,
	type ClockHandPicture,
	type ClockPlate,
	type ClockScene
} from '#lib/core/nomination-clock/clock-file.ts';
import { SOUND_TYPES } from '#lib/core/sound/sound-pack.ts';
import {
	aboutRow,
	authorRow,
	DOT,
	formatRow,
	ID_ROW,
	kindRow,
	nameRow,
	one,
	PICTURE_LIMIT,
	rows,
	typeList,
	type FileGuide
} from './guide.ts';

/** A clock that isn't a scene, whose own parts it can't do without. */
type DrawnClock = ClockFile & Required<Pick<ClockFile, 'face' | 'hand' | 'colors'>>;

export const NOMINATION_CLOCK_GUIDE: FileGuide = {
	about: 'The clock in the middle of the board while the town votes on a nomination.',
	notes: [
		'The app writes the count on the face, and draws a mark round its edge for each player and the hands that are up, so every clock reads the same.',
		'Bulbs and segments fill the outer quarter of the face, so keep that part of your picture dark and plain.',
		'The file holds its own pictures, each as data:image/…;base64,… One that links to them is refused.',
		'New nomination clock in the Library makes this file from your pictures and sounds, and finds the ends of the hand and the name plate by itself.',
		'A clock needs only its face, hand and colours. A part left out stays the app’s own.',
		'A scene has pictures for the stages of the vote instead, and only marks and sounds from a clock. The app writes the count under it.'
	],
	limits: [
		PICTURE_LIMIT,
		{
			name: 'Sounds',
			// A recording's text is a third longer than the recording itself.
			value: `${typeList(SOUND_TYPES)}, about ${Math.round((MAX_CLOCK_SOUND_CHARS * 0.75) / 1000)} kB each at most (15 seconds of MP3)`
		}
	],
	objects: [
		one(
			'',
			'The clock itself.',
			rows<DrawnClock>({
				kind: kindRow(CLOCK_KIND),
				format: formatRow(CLOCK_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_CLOCK_NAME),
				author: authorRow(MAX_CLOCK_AUTHOR),
				about: aboutRow(MAX_CLOCK_ABOUT),
				face: {
					type: 'picture',
					about: 'The clock’s face, square. It is shown as a circle. Not in a scene.'
				},
				hand: { type: 'object', about: 'The hand, which turns to each player. Not in a scene.' },
				colors: {
					type: 'object of colours',
					about: 'What the app writes on the face in. Not in a scene.'
				},
				scene: {
					type: 'object of pictures',
					optional: true,
					about: 'A scene, in place of the face, hand and colours.'
				},
				ticks: {
					type: 'true',
					optional: true,
					about: 'The hand snaps from player to player. Left out, it glides.'
				},
				rim: {
					type: CLOCK_RIMS.join(' or '),
					optional: true,
					about:
						'What lights round the edge for each counted vote: a bulb, or a segment of a ring. Left out, it is a line.'
				},
				behind: {
					type: 'picture',
					optional: true,
					about: 'Drawn round the clock, two and a half times its width, under the seats.'
				},
				enough: {
					type: 'object',
					optional: true,
					about: 'The face once there are enough votes. Left out, the clock glows gold.'
				},
				plate: { type: 'object', optional: true, about: 'Behind the nominated player’s name.' },
				marks: { type: 'object of pictures', optional: true, about: 'The marks on the seats.' },
				sounds: {
					type: 'object of sounds',
					optional: true,
					about:
						'What the Town Square and players’ devices play, each as data:audio/…;base64,… It never sounds on the Storyteller’s device.'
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
			rows<DrawnClock['colors']>({
				numbers: { type: 'colour', about: 'The count.' },
				marks: { type: 'colour', about: 'Each player’s mark round the edge.' },
				counted: { type: 'colour', about: 'The mark of a player whose vote is counted.' }
			})
		),
		one(
			'scene',
			'A picture for each stage of the vote, shown whole. One left out shows the stage before it.',
			rows<ClockScene>({
				none: { type: 'picture', about: 'No votes, until a third of those needed.' },
				third: { type: 'picture', optional: true, about: 'From a third of the votes needed.' },
				twoThirds: { type: 'picture', optional: true, about: 'From two thirds of them.' },
				enough: { type: 'picture', about: 'Enough votes.' }
			})
		),
		one(
			'enough',
			'The face for enough votes.',
			rows<NonNullable<ClockExtras['enough']>>({
				face: { type: 'picture', about: 'As the clock’s own face.' },
				numbers: { type: 'colour', about: 'The count on it.' }
			})
		),
		one(
			'plate',
			'The name plate. Its middle stretches to fit the name, as the hand’s does.',
			rows<ClockPlate>({
				picture: { type: 'picture', about: 'The plate, with no empty space round it.' },
				base: { type: 'whole number', about: 'How many pixels on the left never stretch.' },
				tip: {
					type: 'whole number',
					about:
						'How many pixels on the right never stretch. With base, less than the picture’s width.'
				},
				text: { type: 'colour', about: 'The name.' }
			})
		),
		one(
			'marks',
			'Pictures on a player’s seat, each in place of the app’s own mark.',
			rows<NonNullable<ClockExtras['marks']>>({
				raised: { type: 'picture', optional: true, about: 'A hand that is up.' },
				counted: { type: 'picture', optional: true, about: 'A hand that has been counted.' },
				nominator: { type: 'picture', optional: true, about: 'Who nominated.' },
				nominated: { type: 'picture', optional: true, about: 'Who is nominated.' }
			})
		),
		one(
			'sounds',
			'Sounds during the count.',
			rows<NonNullable<ClockExtras['sounds']>>({
				vote: { type: 'sound', optional: true, about: 'As each raised hand is counted.' },
				enough: {
					type: 'sound',
					optional: true,
					about: 'As the count reaches enough votes, in place of the other.'
				}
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
		colors: { ...DEFAULT_CLOCK_COLORS },
		plate: { picture: DOT, base: 0, tip: 0, text: DEFAULT_CLOCK_COLORS.numbers },
		marks: { counted: DOT }
	}
};
