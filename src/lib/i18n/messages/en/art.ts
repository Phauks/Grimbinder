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
		'Choose an art pack, or pictures named after characters (outlaw.png, or outlaw_e.png for the evil Outlaw).',
	'art.matched': { one: '{count} character', other: '{count} characters' },
	'art.unmatched': "Couldn't match: {names}",
	'art.added': 'Added {name}',
	'art.saveOffered': "Save the Storyteller's art",
	'art.pictures': 'Pictures',
	'art.author': 'Author',
	'art.delete': 'Delete {name}',
	'art.deleteConfirm': 'Delete {name}?',
	'art.problem.not-a-pack': "This file isn't an art pack.",
	'art.problem.other-format': 'This art pack was made for another version of the app.',
	'art.problem.too-large': 'This art pack is too large (1.9 MB at most).',
	'art.problem.no-id': 'This art pack has no ID.',
	'art.problem.no-name': 'Give the art pack a name.',
	'art.problem.too-long': "The art pack's {where} is too long.",
	'art.problem.no-pictures': 'None of the pictures matched a character.',
	'art.problem.too-many': 'This art pack names too many characters (1,000 at most).',
	'art.problem.bad-picture': "The picture for {where} isn't an https link or a picture.",
	'art.problem.unreadable': "Couldn't read this file."
} as const;
