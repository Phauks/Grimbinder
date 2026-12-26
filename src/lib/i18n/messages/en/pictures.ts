/** The check of pictures people show to others (core/protocol/pictures). */
export const pictures = {
	'pictures.held': 'This picture didn’t pass our check',
	'pictures.heldLine':
		'Our automatic check thinks this picture might be sexual, which isn’t allowed. It can be wrong.',
	'pictures.askLine': 'Only you will see the picture until an admin has checked it.',
	'pictures.takeOut': 'Remove',
	'pictures.ask': 'Ask an admin',
	'pictures.askFailed': 'Couldn’t reach an admin. Check your connection.',
	'pictures.waiting': 'An admin is checking it',
	'pictures.removed': 'An admin removed this picture',
	'pictures.removedLine': 'It isn’t allowed here. You can choose another.',
	'pictures.show': 'Show picture',
	'pictures.hide': 'Hide picture',
	'pictures.toCheck': 'The picture',
	'pictures.remove': 'Remove it',
	'pictures.removeAsk': 'Remove this picture?',
	'pictures.removeLine': 'This hides it from everyone. We’ll tell its owner which rule it broke.',
	'pictures.removeNotAbuse':
		'If it shows someone under 18 in a sexual way, choose “Report as child abuse” instead.',
	'pictures.allow': 'Allow it',
	'pictures.childAbuse': 'Report as child abuse',
	'pictures.childAbuseAsk': 'Report this picture as child abuse?',
	'pictures.childAbuseLine':
		'This hides the picture from everyone, you included, and locks a copy away for about a year, because the law asks for it. This can’t be undone. Then report it yourself at report.cybertip.org: the app doesn’t send it.',
	'pictures.childAbuseWhere': 'Report child abuse to the authorities',
	'pictures.byLink': 'Hide a picture by its link',
	'pictures.byLinkLine':
		'For a picture from Tabletop Simulator. It’s hidden right away, and opens as a report for you to decide.',
	'pictures.link': 'Link to the picture',
	'pictures.linkEmpty': 'There’s no picture at that link.',
	'pictures.decided': 'An admin has already decided about this picture.'
} as const;
