/**
 * Character art packs (src/lib/features/art): the Character art choice, adding a pack and the
 * pack's Library pane (Trevor, 2026-12-17).
 */
export const art = {
	'art.setting': 'Character art',
	'art.appIcons': 'App icons',
	'art.storyteller': "Storyteller's: {name}",
	'art.storytellerGone': "Storyteller's art",
	'art.add': 'Add art pack',
	'art.addTitle': 'Add art pack',
	'art.name': 'Name',
	'art.choose': 'Choose files',
	'art.chooseHelp':
		'An art pack file, or pictures named after characters (imp.png, imp_e.png for the evil Imp).',
	'art.matched': { one: '{count} character', other: '{count} characters' },
	'art.unmatched': 'Not matched: {names}',
	'art.added': 'Added {name}',
	'art.saveOffered': "Save the Storyteller's art",
	'art.pictures': 'Pictures',
	'art.author': 'Author',
	'art.delete': 'Delete {name}',
	'art.deleteConfirm': 'Delete {name}?',
	'art.problem.not-a-pack': 'This file is not an art pack.',
	'art.problem.other-format': 'This art pack was made for another version of the app.',
	'art.problem.too-large': 'This art pack is too large (most 1.9 MB).',
	'art.problem.no-id': 'This art pack has no id.',
	'art.problem.no-name': 'Give the art pack a name.',
	'art.problem.too-long': "The art pack's {where} is too long.",
	'art.problem.no-pictures': 'No pictures matched a character.',
	'art.problem.too-many': 'This art pack names too many characters (most 1,000).',
	'art.problem.bad-picture': 'The picture for {where} is not an https link or a picture.',
	'art.problem.unreadable': 'This file could not be read.'
} as const;
