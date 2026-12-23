/**
 * Clocks people make for votes on nominations and share (src/lib/features/nomination-clock),
 * picked in Theme > Board (Trevor, 2026-12-22).
 */
export const nominationClock = {
	'nomination-clock.setting': 'Nomination clock',
	'nomination-clock.builtIn': 'Built in',
	'nomination-clock.find': 'Find in Workshop',
	'nomination-clock.new': 'New nomination clock',
	'nomination-clock.edit': 'Edit {name}',
	'nomination-clock.delete': 'Delete {name}',
	'nomination-clock.deleteConfirm': 'Delete {name}?',
	'nomination-clock.author': 'Author',
	'nomination-clock.next': 'Count the next player',
	'nomination-clock.name': 'Name',
	'nomination-clock.face': 'Face',
	'nomination-clock.faceHelp': 'A round picture',
	'nomination-clock.hand': 'Hand',
	'nomination-clock.handHelp': 'Pointing right. Its middle stretches to reach each seat',
	'nomination-clock.choose': 'Choose',
	'nomination-clock.handSize': 'Hand size',
	'nomination-clock.color.numbers': 'Numbers',
	'nomination-clock.color.marks': 'Marks round the edge',
	'nomination-clock.color.counted': 'Counted votes',
	'nomination-clock.ticks': 'Hand ticks from seat to seat',
	'nomination-clock.saved': '{name} is in your Library',
	'nomination-clock.problem.unreadable': "That picture can't be read. Try a PNG, JPEG or WebP.",
	'nomination-clock.problem.not-saved': "The clock couldn't be saved on this device.",
	'nomination-clock.problem.not-clock': 'This file is not a nomination clock.',
	'nomination-clock.problem.other-format': 'This clock was made for another version of the app.',
	'nomination-clock.problem.too-large': "This clock's pictures are too large.",
	'nomination-clock.problem.no-id': 'This clock has no id.',
	'nomination-clock.problem.no-name': 'Give the clock a name.',
	'nomination-clock.problem.too-long': "The clock's name, author or about is too long.",
	'nomination-clock.problem.bad-picture':
		'A picture is missing, or is not a PNG, JPEG or WebP of at most 1024 pixels a side: {where}',
	'nomination-clock.problem.bad-hand': "The hand's size or the ends that don't stretch are wrong.",
	'nomination-clock.problem.bad-color':
		'A color is missing or is not a six-digit hex color: {where}'
} as const;
