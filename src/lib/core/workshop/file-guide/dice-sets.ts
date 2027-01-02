/** The dice set: what someone's dice are made of, their colours and the pictures on them. */
import {
	DICE_SET_FORMAT,
	DICE_SET_KIND,
	MAX_DICE_SET_ABOUT,
	MAX_DICE_SET_AUTHOR,
	MAX_DICE_SET_NAME,
	type DiceSetFile,
	type SidePicture
} from '#lib/core/dice-sets/dice-set-file.ts';
import { DICE_LOOKS } from '#lib/core/open-table/dice-looks.ts';
import { DIE_SIDES } from '#lib/core/open-table/live-parts.ts';
import {
	aboutRow,
	authorRow,
	DOT,
	formatRow,
	ID_ROW,
	kindRow,
	many,
	nameRow,
	one,
	PICTURE_LIMIT,
	rows,
	type FileGuide
} from './guide.ts';

export const DICE_SET_GUIDE: FileGuide = {
	about: 'How one person’s dice look, in any game that has dice.',
	notes: [
		'Only whoever uses it sees it: everyone at a table has their own dice.',
		'Dice that come with pictures of their own, as some games do, keep those and their colour.',
		'The file holds its own pictures, each as data:image/…;base64,… One that links to them is refused.',
		'New dice set in the Library makes this file from your pictures.'
	],
	limits: [PICTURE_LIMIT],
	objects: [
		one(
			'',
			'The set itself.',
			rows<DiceSetFile>({
				kind: kindRow(DICE_SET_KIND),
				format: formatRow(DICE_SET_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_DICE_SET_NAME),
				author: authorRow(MAX_DICE_SET_AUTHOR),
				about: aboutRow(MAX_DICE_SET_ABOUT),
				look: { type: 'text', about: 'What the dice are made of.', values: DICE_LOOKS },
				colour: {
					type: 'colour',
					optional: true,
					about: 'Of every die, as #rrggbb. Left out, each keeps its own.'
				},
				numbers: {
					type: 'colour',
					optional: true,
					about: 'Of the numbers and dots, as #rrggbb. Left out, one that suits the look.'
				},
				sides: {
					type: 'object of lists',
					optional: true,
					about: `Pictures, by how many sides the die has: ${DIE_SIDES.join(', ')}. Each list has one entry a side, from the 1 up, and null keeps the number.`
				}
			})
		),
		many(
			'sides.6[]',
			'What one side shows.',
			rows<SidePicture>({
				picture: { type: 'picture', about: 'Square. Cut into the side like a number.' },
				whole: {
					type: 'true',
					optional: true,
					about: 'Printed over the whole side instead.'
				}
			})
		)
	],
	example: {
		kind: DICE_SET_KIND,
		format: DICE_SET_FORMAT,
		id: 'bone-and-gold',
		name: 'Bone and gold',
		look: 'ivory',
		colour: '#efe2c4',
		numbers: '#8a6a1c',
		sides: { 6: [{ picture: DOT, whole: true }, null, null, null, null, { picture: DOT }] }
	}
};
