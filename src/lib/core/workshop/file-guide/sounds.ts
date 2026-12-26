import {
	MAX_PACK_SOUNDS,
	MAX_SOUND_CREDIT,
	MAX_SOUND_LICENCE,
	MAX_SOUND_NAME,
	MAX_SOUND_PACK_ABOUT,
	MAX_SOUND_PACK_AUTHOR,
	MAX_SOUND_PACK_NAME,
	PACK_MUSIC,
	SOUND_PACK_FORMAT,
	SOUND_PACK_KIND,
	SOUND_TYPES,
	type PackSound,
	type SoundPack
} from '#lib/core/sound/sound-pack.ts';
import { SOUND_TAGS } from '#lib/core/sound/sound-tags.ts';
import { SOUND_MOMENTS } from '#lib/core/sound/soundboard.ts';
import {
	aboutRow,
	authorRow,
	formatRow,
	ID_ROW,
	kindRow,
	many,
	nameRow,
	one,
	rows,
	typeList,
	type FileGuide
} from './guide.ts';

export const SOUND_PACK_GUIDE: FileGuide = {
	about: 'Recordings that play at a game’s moments, as music, or from the Sounds list.',
	notes: [
		'A pack belongs to no game: its sounds can be picked for any moment in any game. A sound that names a moment is chosen for it by Use for game moments.',
		'Every recording is held in the file, so a pack plays with no signal and never loads from another site.',
		'Several sounds may name the same moment. A different one plays each time.'
	],
	limits: [
		{ name: 'Sounds', value: `1 to ${MAX_PACK_SOUNDS}` },
		{ name: 'Recordings', value: typeList(SOUND_TYPES) }
	],
	objects: [
		one(
			'',
			'The pack itself.',
			rows<SoundPack>({
				kind: kindRow(SOUND_PACK_KIND),
				format: formatRow(SOUND_PACK_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_SOUND_PACK_NAME),
				author: authorRow(MAX_SOUND_PACK_AUTHOR),
				about: aboutRow(MAX_SOUND_PACK_ABOUT),
				sounds: { type: 'list of sounds', about: 'The recordings, in the order they are listed.' }
			})
		),
		many(
			'sounds',
			'One recording.',
			rows<PackSound>({
				id: { type: 'id', about: 'Its own within the pack.' },
				name: nameRow(MAX_SOUND_NAME),
				audio: {
					type: 'recording',
					about: `The recording itself, as data:audio/…;base64,… in ${typeList(SOUND_TYPES)}. A link is refused.`
				},
				moment: {
					type: 'text',
					optional: true,
					about: 'The game moment it suits. Leave it out for a sound played by hand.',
					values: SOUND_MOMENTS
				},
				music: {
					type: 'text',
					optional: true,
					about:
						'Set for music, looped under the day, the night or either. A sound has a moment or music, never both.',
					values: PACK_MUSIC
				},
				loop: { type: 'true', optional: true, about: 'Plays until it is stopped.' },
				tags: {
					type: 'list of text',
					optional: true,
					about: 'What it holds that a listener may choose to skip on their device.',
					values: SOUND_TAGS
				},
				licence: {
					type: 'text',
					optional: true,
					about: `The recording’s licence, such as CC0 or CC BY 4.0, ${MAX_SOUND_LICENCE} characters at most.`
				},
				credit: {
					type: 'text',
					optional: true,
					about: `Who made it and where it is from, ${MAX_SOUND_CREDIT} characters at most.`
				},
				people: {
					type: 'list of credits',
					optional: true,
					about:
						'Everyone its Workshop item credits for it. Publish takes them from Credits, never from the file.'
				}
			})
		)
	],
	example: {
		kind: SOUND_PACK_KIND,
		format: SOUND_PACK_FORMAT,
		id: 'harbour',
		name: 'Harbour sounds',
		sounds: [
			{
				id: 'fog-horn',
				name: 'Fog horn',
				moment: 'dusk',
				licence: 'CC0',
				credit: 'Recorded at the pier',
				audio: 'data:audio/ogg;base64,T2dnUwACAAAAAAAAAAA='
			}
		]
	}
};
