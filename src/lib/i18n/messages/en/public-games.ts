/**
 * Public games (online play, lobbies step 1; src/lib/features/public-games): listed online
 * games anyone can browse, each with its own page, and the Storyteller's listing.
 */
export const publicGames = {
	'publicGames.title': 'Public games',
	'publicGames.host': 'Host a public game',
	'publicGames.search': 'Search games',
	'publicGames.searchHint': 'Name, code, script or host',
	'publicGames.filters': 'Filters',
	'publicGames.game': 'Game',
	'publicGames.allGames': 'All games',
	'publicGames.language': 'Language',
	'publicGames.anyLanguage': 'Any language',
	'publicGames.freeSeat': 'Has a free seat',
	'publicGames.tags': 'Tags',
	'publicGames.show': {
		one: 'Show {count}',
		other: 'Show {count}'
	},
	'publicGames.loadFailed': 'Could not load Public games. Check the connection and try again.',
	// The list's columns.
	'publicGames.colHost': 'Host',
	'publicGames.colCode': 'Code',
	'publicGames.colSeats': 'Seats',
	'publicGames.colStarts': 'Starts',
	'publicGames.colPing': 'Ping',
	'publicGames.seatsOf': '{seated} of {seats}',
	'publicGames.seatedOf': '{seated} of {seats} seated',
	'publicGames.now': 'Now',
	'publicGames.playing': 'Playing',
	'publicGames.playingPhase': 'Playing, {phase}',
	'publicGames.inMinutes': {
		one: 'In {count} min',
		other: 'In {count} min'
	},
	'publicGames.inHours': {
		one: 'In {count} hour',
		other: 'In {count} hours'
	},
	'publicGames.ms': '{ms} ms',
	'publicGames.pingUnknown': 'Not measured',
	// The host's chosen tags, the same words on every listing.
	'publicGames.tag.beginners': 'Beginners welcome',
	'publicGames.tag.experienced': 'Experienced only',
	'publicGames.tag.teaching': 'Teaching game',
	'publicGames.tag.casual': 'Casual',
	'publicGames.tag.homebrew': 'Homebrew characters',
	'publicGames.talk': 'Talk',
	'publicGames.talkVoice': 'Voice',
	'publicGames.talkVideo': 'Voice and video',
	'publicGames.video': 'Video',
	// About 250 kbit/s a camera and 64 kbit/s a voice, for a full table (online play write-up).
	'publicGames.data': 'Data',
	'publicGames.dataVoice': 'About 0.5 Mbps',
	'publicGames.dataVideo': 'About 3 Mbps',
	// A game's own page.
	'publicGames.starts': 'Starts',
	'publicGames.seats': 'Seats',
	'publicGames.joinCode': 'Join code',
	'publicGames.copyCode': 'Copy join code',
	'publicGames.codeCopied': 'Join code copied',
	'publicGames.connection': 'Connection',
	'publicGames.about': 'About',
	'publicGames.open': 'Open',
	'publicGames.join': 'Join',
	'publicGames.share': 'Share',
	'publicGames.linkCopied': 'Link copied',
	'publicGames.gone': 'This game is no longer listed.',
	'publicGames.backToList': 'Public games',
	// Public games need an account, so players can report and block each other.
	'publicGames.signInTitle': 'Sign in to play',
	'publicGames.signInBody':
		'Public games need an account, so players can report and block each other. Games you join with a code from a friend don’t.',
	'publicGames.signIn': 'Sign in',
	// The Storyteller's listing, from New game and the game's Session.
	'publicGames.listing': 'Public listing',
	'publicGames.listOnStart': 'List in Public games',
	'publicGames.listed': 'Listed in Public games',
	'publicGames.aboutGame': 'About the game',
	'publicGames.name': 'Name',
	'publicGames.description': 'Description',
	'publicGames.table': 'Table',
	'publicGames.listRefusedSignIn': 'Sign in to list this game in Public games.',
	'publicGames.listRefusedInvalid': 'Give the game a name, then try again.',
	'publicGames.listOffline': 'Not connected. The listing is sent when the room is back.'
} as const;
