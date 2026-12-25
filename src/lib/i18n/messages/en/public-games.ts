/**
 * Public games (online play, lobbies step 1; src/lib/features/public-games): listed online
 * games anyone can browse, each with its own page, and the Storyteller's listing.
 */
export const publicGames = {
	'public-games.title': 'Public games',
	/** The name other sites see on the list of open games (open-games-feed.ts). */
	'public-games.feedTitle': 'Open public games',
	'public-games.host': 'Host a public game',
	'public-games.search': 'Search games',
	'public-games.searchHint': 'Name, code, script or host',
	'public-games.filters': 'Filters',
	'public-games.game': 'Game',
	'public-games.allGames': 'All games',
	'public-games.language': 'Language',
	'public-games.spectators': 'Spectators',
	'public-games.spectatorsAllowed': 'Allowed',
	'public-games.spectatorsNo': 'No',
	'public-games.spectatorsNotAllowed': 'Not allowed',
	'public-games.noSpectators': 'No spectators',
	'public-games.anyLanguage': 'Any language',
	'public-games.freeSeat': 'Has a free seat',
	'public-games.tags': 'Tags',
	'public-games.show': {
		one: 'Show {count}',
		other: 'Show {count}'
	},
	'public-games.loadFailed': 'Couldn’t load Public games. Check your connection and try again.',
	// The list's columns.
	'public-games.colHost': 'Host',
	'public-games.colCode': 'Code',
	'public-games.colSeats': 'Seats',
	'public-games.colStarts': 'Starts',
	'public-games.colPing': 'Ping',
	'public-games.seatsOf': '{seated} of {seats}',
	'public-games.seatedOf': '{seated} of {seats} seated',
	'public-games.now': 'Now',
	'public-games.playing': 'Playing',
	'public-games.playingPhase': 'Playing, {phase}',
	'public-games.inMinutes': {
		one: 'In {count} min',
		other: 'In {count} min'
	},
	'public-games.inHours': {
		one: 'In {count} hour',
		other: 'In {count} hours'
	},
	'public-games.ms': '{ms} ms',
	'public-games.pingUnknown': 'Not measured',
	// The host's chosen tags, the same words on every listing.
	'public-games.tag.slow': 'Slow game',
	'public-games.tag.new': 'New players welcome',
	'public-games.tag.experienced': 'Experienced only',
	'public-games.tag.teaching': 'Teaching game',
	'public-games.tag.casual': 'Casual',
	'public-games.tag.recorded': 'Recorded or streamed',
	'public-games.tag.new-storyteller': 'New Storyteller',
	'public-games.tag.lgbtq-friendly': 'LGBTQ+ friendly',
	'public-games.tag.homebrew': 'Homebrew characters',
	'public-games.players': 'Players',
	'public-games.playersEveryone': 'Everyone',
	'public-games.talk': 'Talk',
	'public-games.talkText': 'By text',
	'public-games.talkVoice': 'Voice',
	'public-games.talkVideo': 'Voice and video',
	'public-games.video': 'Video',
	// About 250 kbit/s a camera and 64 kbit/s a voice, for a full table (online play write-up).
	'public-games.data': 'Data',
	'public-games.dataText': 'Very little',
	'public-games.dataVoice': 'About 0.5 Mbps',
	'public-games.dataVideo': 'About 3 Mbps',
	// A game's own page.
	'public-games.starts': 'Starts',
	'public-games.seats': 'Seats',
	'public-games.joinCode': 'Join code',
	'public-games.copyCode': 'Copy join code',
	'public-games.codeCopied': 'Join code copied',
	'public-games.connection': 'Connection',
	'public-games.about': 'About',
	'public-games.open': 'Open',
	'public-games.join': 'Join',
	'public-games.share': 'Share',
	'public-games.linkCopied': 'Link copied',
	'public-games.gone': 'This game is no longer listed.',
	'public-games.backToList': 'Public games',
	// Public games need an account, so players can report and block each other.
	'public-games.signInBody':
		'You need an account to play public games, so that players can report and block each other. You don’t need one to join a friend’s game with a code.',
	// The Storyteller's listing, from New game and the game's Session.
	'public-games.listing': 'Public listing',
	// New game's Visibility card: Public lists the game as it starts, Private (off) doesn't.
	'public-games.visibility': 'Visibility',
	'public-games.public': 'Public',
	'public-games.listed': 'Listed in Public games',
	'public-games.aboutGame': 'About the game',
	'public-games.name': 'Name',
	'public-games.description': 'Description',
	'public-games.table': 'Table',
	'public-games.listRefusedAge': 'Public games are for people {age} or over.',
	'public-games.listRefusedSuspended':
		'Your account is suspended, so you can’t list games in Public games.',
	'public-games.listRefusedSignIn': 'Sign in to list this game in Public games.',
	'public-games.listRefusedInvalid': 'Give the game a name, then try again.',
	'public-games.listOffline': 'You’re offline. We’ll list the game when the room reconnects.',
	'public-games.alerts': 'Game alerts',
	'public-games.alerts.tell': 'Tell me when a game opens',
	'public-games.alerts.games': 'Games',
	'public-games.alerts.anyGame': 'Any game',
	'public-games.alerts.languages': 'Languages',
	'public-games.alerts.days': 'Days',
	'public-games.alerts.anyDay': 'Any day',
	'public-games.alerts.from': 'From',
	'public-games.alerts.until': 'Until',
	'public-games.alerts.on': 'Game alerts are on',
	'public-games.alerts.off': 'Game alerts are off',
	'public-games.alerts.failed': "Couldn't change your game alerts",
	'public-games.alerts.signIn': 'Sign in to hear when a game opens.',
	'public-games.push.title': '{name} is open'
} as const;
