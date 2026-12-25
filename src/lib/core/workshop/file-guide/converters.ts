/** Converters: one game's characters and what each becomes in another. */
import {
	CONVERTER_FORMAT,
	CONVERTER_KIND,
	MAX_CONVERTER_ABOUT,
	MAX_CONVERTER_AUTHOR,
	MAX_CONVERTER_NAME,
	MAX_PAIRS,
	type ConverterFile
} from '#lib/core/converters/converter-file.ts';
import {
	aboutRow,
	authorRow,
	formatRow,
	ID_ROW,
	kindRow,
	nameRow,
	one,
	rows,
	type FileGuide
} from './guide.ts';

export const CONVERTER_GUIDE: FileGuide = {
	about:
		'A list of pairs that turns a script for one game into the same script for another, and back.',
	notes: [
		'The game it converts to is a Workshop item of its own. Choose it under Dependencies when you publish, so people get both. Do the same for the game it converts from, if that’s a Workshop item too.',
		'Give fromId, and it works both ways: the app picks the direction from the script. If two characters become the same one, it turns back into the first of them.',
		'A script’s own characters stay as they are. A character with no pair is left out, and the app names it before anything is saved.'
	],
	limits: [{ name: 'Pairs', value: `1 to ${MAX_PAIRS}` }],
	objects: [
		one(
			'',
			'The converter itself.',
			rows<ConverterFile>({
				kind: kindRow(CONVERTER_KIND),
				format: formatRow(CONVERTER_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_CONVERTER_NAME),
				author: authorRow(MAX_CONVERTER_AUTHOR),
				about: aboutRow(MAX_CONVERTER_ABOUT),
				from: { type: 'text', about: 'The name of the game its scripts are for.' },
				fromId: {
					type: 'text',
					optional: true,
					about: 'The id in that game’s own file, so scripts can be converted back to it.'
				},
				to: { type: 'object', about: 'The game they become scripts of.' },
				pairs: {
					type: 'object of ids',
					about:
						'Each character’s id in the first game, with the id of the one it becomes: "seer": "oracle".'
				}
			})
		),
		one(
			'to',
			'The game the scripts become.',
			rows<ConverterFile['to']>({
				id: { type: 'text', about: 'The id in that game’s own file.' },
				name: { type: 'text', about: 'Its name, as people know it.' }
			})
		)
	],
	example: {
		kind: CONVERTER_KIND,
		format: CONVERTER_FORMAT,
		id: 'village-to-harbour',
		name: 'Village to harbour',
		from: 'Werewolf',
		to: { id: 'harbour-nights', name: 'Harbour Nights' },
		pairs: { seer: 'lookout', werewolf: 'smuggler' }
	}
};
