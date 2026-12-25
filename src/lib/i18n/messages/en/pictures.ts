/** The check of pictures people show to others (core/protocol/pictures). */
export const pictures = {
	'pictures.held': 'This picture didn’t pass our check',
	'pictures.heldLine':
		'Our automatic check thinks this picture might be sexual, which isn’t allowed. It can be wrong.',
	'pictures.askLine':
		'If you ask an admin, only you will see the picture until they’ve looked at it.',
	'pictures.takeOut': 'Remove',
	'pictures.ask': 'Ask an admin',
	'pictures.askFailed': 'Couldn’t reach an admin. Check your connection, then try again.',
	'pictures.waiting': 'An admin is checking it',
	'pictures.removed': 'An admin removed this picture',
	'pictures.removedLine': 'It isn’t allowed here. You can choose another one.',
	'pictures.show': 'Show picture',
	'pictures.hide': 'Hide picture',
	'pictures.toCheck': 'The picture',
	'pictures.remove': 'Remove it',
	'pictures.allow': 'Allow it',
	'pictures.decided': 'An admin has already decided about this picture.'
} as const;
