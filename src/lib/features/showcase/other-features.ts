import type { ShowcaseGroup } from './showcase-items.ts';

/** The Features page's rows round a game: what to play, the Workshop, making things, looks and people. */
export const OTHER_FEATURES: readonly ShowcaseGroup[] = [
	{
		id: 'games',
		icon: 'categories',
		label: 'showcase.shortGames',
		title: 'showcase.groupGames',
		items: [
			{
				id: 'new',
				icon: 'add',
				title: 'showcase.newGame',
				line: 'showcase.newGameLine',
				target: { page: '/new' }
			},
			{
				id: 'how-to-win',
				icon: 'feedback',
				title: 'showcase.howToWin',
				line: 'showcase.howToWinLine',
				target: { page: '/new' },
				spot: '[data-testid="how-to-win"]'
			}
		]
	},
	{
		id: 'workshop',
		icon: 'search',
		label: 'showcase.shortWorkshop',
		title: 'showcase.groupWorkshop',
		items: [
			{
				id: 'discover',
				icon: 'discover',
				title: 'showcase.discover',
				line: 'showcase.discoverLine',
				target: { page: '/workshop/discover' }
			},
			{
				id: 'scripts',
				icon: 'search',
				title: 'showcase.scripts',
				line: 'showcase.scriptsLine',
				target: { page: '/scripts' }
			},
			{
				id: 'categories',
				icon: 'categories',
				title: 'showcase.categories',
				line: 'showcase.categoriesLine',
				target: { page: '/workshop/categories' }
			},
			{
				id: 'charts',
				icon: 'charts',
				title: 'showcase.charts',
				line: 'showcase.chartsLine',
				target: { page: '/workshop/charts' }
			},
			{
				// A creator's downloads and favourites over time, from My items (2026-12-25).
				id: 'numbers',
				icon: 'charts',
				title: 'showcase.numbers',
				line: 'showcase.numbersLine',
				target: { page: '/workshop/mine/numbers' }
			},
			{
				// Version locking: each item on Latest or kept (2026-12-18).
				id: 'updates',
				icon: 'refresh',
				title: 'showcase.updates',
				line: 'showcase.updatesLine',
				target: { page: '/workshop/updates' }
			},
			{
				// On each Workshop item's page, reached from Search (round 2, Trevor 2026-12-18).
				id: 'reviews',
				icon: 'recommend',
				title: 'showcase.reviews',
				line: 'showcase.reviewsLine',
				target: { page: '/scripts' }
			},
			{
				id: 'collections',
				icon: 'bundle',
				title: 'showcase.collections',
				line: 'showcase.collectionsLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// On each item of a collection, for everyone or only you (Trevor, 2026-12-25).
				id: 'collection-notes',
				icon: 'notes',
				title: 'showcase.collectionNotes',
				line: 'showcase.collectionNotesLine',
				target: { page: '/library' }
			},
			{
				// The + on every row of the Workshop's lists (Trevor, 2026-12-25).
				id: 'add-from-lists',
				icon: 'add',
				title: 'showcase.addFromLists',
				line: 'showcase.addFromListsLine',
				target: { page: '/scripts' }
			},
			{
				id: 'my-items',
				icon: 'publish',
				title: 'showcase.myItems',
				line: 'showcase.myItemsLine',
				target: { page: '/workshop/mine' }
			},
			{
				// On an item's page, and Team on the Account page (Trevor, 2026-12-22).
				id: 'collaborators',
				icon: 'accounts',
				title: 'showcase.collaborators',
				line: 'showcase.collaboratorsLine',
				target: { page: '/workshop/mine' }
			},
			{
				// The Game designer with an item's shared draft open (plan M214, Trevor, 2026-12-27).
				id: 'edit-together',
				icon: 'edit',
				title: 'showcase.editTogether',
				line: 'showcase.editTogetherLine',
				target: { page: '/workshop/mine' }
			},
			{
				// The Share window on an item's page (Trevor, 2026-12-22, mockups-13).
				id: 'private-sharing',
				icon: 'share',
				title: 'showcase.privateSharing',
				line: 'showcase.privateSharingLine',
				target: { page: '/workshop/mine' }
			},
			{
				// On the Publish dialog and an item's page (Trevor, 2026-12-24, mockups-15 B).
				id: 'item-pictures',
				icon: 'scanPictures',
				title: 'showcase.itemPictures',
				line: 'showcase.itemPicturesLine',
				target: { page: '/scripts' }
			},
			{
				// On the Publish dialog and an item's page (Trevor, 2026-12-26, "Credit every part, as drawn").
				id: 'item-credits',
				icon: 'players',
				title: 'showcase.itemCredits',
				line: 'showcase.itemCreditsLine',
				target: { page: '/workshop/mine' }
			},
			{
				// On the Publish dialog and the Versions tab (Trevor, 2026-12-24, mockups-15).
				id: 'version-numbers',
				icon: 'refresh',
				title: 'showcase.versionNumbers',
				line: 'showcase.versionNumbersLine',
				target: { page: '/workshop/mine' }
			},
			{
				// On an item's Versions tab, and from Update (Trevor, 2026-12-27).
				id: 'compare-versions',
				icon: 'changes',
				title: 'showcase.compareVersions',
				line: 'showcase.compareVersionsLine',
				target: { page: '/scripts' }
			},
			{
				// Every publish says whether AI was used (Trevor, 2026-12-22, mockups-14 A).
				id: 'ai-use',
				icon: 'info',
				title: 'showcase.aiUse',
				line: 'showcase.aiUseLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-ai"]'
			},
			{
				// Another site's scripts in Search, as a Workshop item (Trevor, 2026-12-24).
				id: 'connectors',
				icon: 'connector',
				title: 'showcase.connectors',
				line: 'showcase.connectorsLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				id: 'languages',
				icon: 'language',
				title: 'showcase.languages',
				line: 'showcase.languagesLine',
				target: { page: '/library' }
			},
			{
				id: 'file-guide',
				icon: 'fileGuide',
				title: 'showcase.fileGuide',
				line: 'showcase.fileGuideLine',
				target: { page: '/workshop/guide' }
			},
			{
				id: 'library',
				icon: 'library',
				title: 'showcase.library',
				line: 'showcase.libraryLine',
				target: { page: '/library' }
			},
			{
				// A game saved as a table for Tabletop Simulator, from its ⋯ (2026-12-25).
				id: 'table-export',
				icon: 'download',
				title: 'showcase.tableExport',
				line: 'showcase.tableExportLine',
				target: { page: '/library' }
			},
			{
				// A Tabletop Simulator table's cards sorted into a game (2026-12-26).
				id: 'table-import',
				icon: 'uploadFile',
				title: 'showcase.tableImport',
				line: 'showcase.tableImportLine',
				target: { page: '/import-table' }
			},
			{
				// Collections or Custom, and one Import box (2026-12-22).
				id: 'import',
				icon: 'uploadFile',
				title: 'showcase.import',
				line: 'showcase.importLine',
				target: { page: '/new' },
				spot: '[data-testid="script-side"]'
			},
			{
				// A Bloodstar script keeps its almanacs and credit (2026-12-25).
				id: 'almanacs',
				icon: 'glossary',
				title: 'showcase.almanacs',
				line: 'showcase.almanacsLine',
				target: { page: '/new' },
				spot: '[data-testid="script-side"]'
			}
		]
	},
	{
		id: 'make',
		icon: 'buildScript',
		label: 'showcase.shortMake',
		title: 'showcase.groupMake',
		items: [
			{
				id: 'build-script',
				icon: 'buildScript',
				title: 'showcase.buildScript',
				line: 'showcase.buildScriptLine',
				target: { page: '/build-script' }
			},
			{
				// Rules inside a script, on with it (2026-12-22).
				id: 'script-rules',
				icon: 'fabled',
				title: 'showcase.scriptRules',
				line: 'showcase.scriptRulesLine',
				target: { page: '/build-script' },
				spot: '[data-testid="builder-rules"]'
			},
			{
				// A style or a font for each part, for a script of one's own (2026-12-22).
				id: 'script-fonts',
				icon: 'fonts',
				title: 'showcase.scriptFonts',
				line: 'showcase.scriptFontsLine',
				target: { page: '/build-script' },
				spot: '[data-testid="builder-fonts"]'
			},
			{
				id: 'build-character',
				icon: 'buildCharacter',
				title: 'showcase.buildCharacter',
				line: 'showcase.buildCharacterLine',
				target: { page: '/build-character' }
			},
			{
				id: 'character-icon',
				icon: 'appearance',
				title: 'showcase.characterIcon',
				line: 'showcase.characterIconLine',
				target: { page: '/build-character' },
				spot: '[data-testid="character-icon"]'
			},
			{
				id: 'build-background',
				icon: 'background',
				title: 'showcase.buildBackground',
				line: 'showcase.buildBackgroundLine',
				target: { page: '/build-background' }
			},
			{
				id: 'build-game',
				icon: 'buildMode',
				title: 'showcase.buildMode',
				line: 'showcase.buildModeLine',
				target: { page: '/build-game' }
			},
			{
				// What a game holds, in the Game designer (M136).
				id: 'game-contents',
				icon: 'players',
				title: 'showcase.gameContents',
				line: 'showcase.gameContentsLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="step.setup"]'
			},
			{
				// How many of each character type are dealt, a rule for each, in the Game designer.
				id: 'deal-designer',
				icon: 'deal',
				title: 'showcase.dealDesigner',
				line: 'showcase.dealDesignerLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="step.setup"]'
			},
			{
				// Lives, money and other numbers a game keeps for each player (M177).
				id: 'player-stats',
				icon: 'favourite',
				title: 'showcase.playerStats',
				line: 'showcase.playerStatsLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="step.setup"]'
			},
			{
				// A game of elections, changed on its own board in the Game designer.
				id: 'election-designer',
				icon: 'nominator',
				title: 'showcase.electionDesigner',
				line: 'showcase.electionDesignerLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// A one night game, its night a row of role cards in the Game designer.
				id: 'night-designer',
				icon: 'night',
				title: 'showcase.nightDesigner',
				line: 'showcase.nightDesignerLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="step.night"]'
			},
			{
				// How the app reads a game's night aloud, paced by its designer.
				id: 'narrator-pauses',
				icon: 'sound',
				title: 'showcase.narratorPauses',
				line: 'showcase.narratorPausesLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="step.night"]'
			},
			{
				// A secret word game, made from the cards its players are dealt in the Game designer.
				id: 'word-designer',
				icon: 'glossary',
				title: 'showcase.wordDesigner',
				line: 'showcase.wordDesignerLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// Games of questions, places, quick guesses, made-up answers and two rooms, changed on
				// the screens of a round in the Game designer.
				id: 'round-designer',
				icon: 'timer',
				title: 'showcase.roundDesigner',
				line: 'showcase.roundDesignerLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// A game's own tests, run in the Game designer (M100).
				id: 'game-tests',
				icon: 'check',
				title: 'showcase.gameTests',
				line: 'showcase.gameTestsLine',
				target: { page: '/build-game' },
				spot: '[data-testid="designer-nav"] [data-section="tests"]'
			},
			{
				id: 'info-tokens',
				icon: 'info',
				title: 'showcase.infoTokens',
				line: 'showcase.infoTokensLine',
				target: { page: '/info-tokens' }
			},
			{
				// Info token sets (2026-12-18): from the Workshop or a file, several in play a game.
				id: 'card-sets',
				icon: 'info',
				title: 'showcase.cardSets',
				line: 'showcase.cardSetsLine',
				target: { page: '/info-tokens' },
				spot: '[data-testid="info-tokens-sets"]'
			},
			{
				id: 'room-map',
				icon: 'roomMap',
				title: 'showcase.roomMap',
				line: 'showcase.roomMapLine',
				target: { page: '/room-map' }
			},
			{
				id: 'analyzer',
				icon: 'reference',
				title: 'showcase.analyzer',
				line: 'showcase.analyzerLine',
				target: { page: '/character-analyzer' }
			},
			{
				// A script of one game made into the same script of another (Trevor, 2026-12-24).
				id: 'converters',
				icon: 'convert',
				title: 'showcase.converters',
				line: 'showcase.convertersLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				id: 'api-keys',
				icon: 'account',
				title: 'showcase.apiKeys',
				line: 'showcase.apiKeysLine',
				target: { page: '/account/api-keys' }
			},
			{
				id: 'api',
				icon: 'api',
				title: 'showcase.api',
				line: 'showcase.apiLine',
				target: { page: '/developers' }
			}
		]
	},
	{
		id: 'look',
		icon: 'appearance',
		label: 'showcase.shortLook',
		title: 'showcase.groupLook',
		items: [
			{
				id: 'theme',
				icon: 'appearance',
				title: 'showcase.theme',
				line: 'showcase.themeLine',
				target: { demo: 'day', view: 'theme' }
			},
			{
				// One font and how text is spaced, for players and Storytellers (2026-12-22).
				id: 'reading',
				icon: 'fonts',
				title: 'showcase.reading',
				line: 'showcase.readingLine',
				target: { demo: 'day', view: 'theme' },
				spot: '[data-testid="theme-panel"] .head'
			},
			{
				// The device's voice reads a card, once switched on (Trevor, 2026-12-23).
				id: 'read-aloud',
				icon: 'sound',
				title: 'showcase.readAloud',
				line: 'showcase.readAloudLine',
				target: { demo: 'day', view: 'theme' },
				spot: '[data-testid="theme-panel"] [data-search-label="Read aloud"]'
			},
			{
				// Added in Settings > Icons; kept and listed in the Library (2026-12-17).
				id: 'art',
				icon: 'appearance',
				title: 'showcase.art',
				line: 'showcase.artLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Found in Search and added in Settings > Sound (2026-12-18).
				id: 'sound-packs',
				icon: 'sound',
				title: 'showcase.soundPacks',
				line: 'showcase.soundPacksLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Word lists and questions anyone can make (2026-12-26): Library, New data pack.
				id: 'data-packs',
				icon: 'hide',
				title: 'showcase.dataPacks',
				line: 'showcase.dataPacksLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Each listener's own choice, in Settings > Sound (Trevor, 2026-12-24).
				id: 'skip-sounds',
				icon: 'sound',
				title: 'showcase.skipSounds',
				line: 'showcase.skipSoundsLine',
				target: { demo: 'day', view: 'sounds' }
			},
			{
				// Saved from your own colours in Settings, or from the Workshop (Trevor, 2026-12-22).
				id: 'shared-themes',
				icon: 'appearance',
				title: 'showcase.sharedThemes',
				line: 'showcase.sharedThemesLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Your own pictures for the clock a nomination's vote shows (Trevor, 2026-12-22).
				id: 'nomination-clocks',
				icon: 'timer',
				title: 'showcase.nominationClocks',
				line: 'showcase.nominationClocksLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Workshop items worn round your seat, picked in the Profile (Trevor, 2026-12-18).
				id: 'laurels',
				icon: 'laurel',
				title: 'showcase.laurels',
				line: 'showcase.laurelsLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// How that laurel moves: motions from the Workshop (Trevor, 2026-12-24 and 2026-12-25).
				id: 'laurel-motions',
				icon: 'motion',
				title: 'showcase.motions',
				line: 'showcase.motionsLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Their own page (Trevor, 2026-12-24); sets come from the Workshop (2026-12-18).
				id: 'achievements',
				icon: 'achievement',
				title: 'showcase.achievements',
				line: 'showcase.achievementsLine',
				target: { page: '/achievements' }
			},
			{
				id: 'use-code',
				icon: 'gift',
				title: 'showcase.useCode',
				line: 'showcase.useCodeLine',
				target: { page: '/code' }
			}
		]
	},
	{
		id: 'people',
		icon: 'friends',
		label: 'showcase.shortPeople',
		title: 'showcase.groupPeople',
		items: [
			{
				id: 'profile',
				icon: 'profile',
				title: 'showcase.profile',
				line: 'showcase.profileLine',
				target: { page: '/profile' }
			},
			{
				id: 'name-colour',
				icon: 'appearance',
				title: 'showcase.nameColour',
				line: 'showcase.nameColourLine',
				target: { page: '/profile' },
				spot: '[data-testid="name-colour"]'
			},
			{
				// Off until its Storyteller turns it on (Trevor, 2026-12-23).
				id: 'storyteller-rating',
				icon: 'recommend',
				title: 'showcase.storytellerRating',
				line: 'showcase.storytellerRatingLine',
				target: { page: '/profile' },
				spot: '[data-testid="share-rating"]'
			},
			{
				id: 'friends',
				icon: 'friends',
				title: 'showcase.friends',
				line: 'showcase.friendsLine',
				target: { page: '/friends' }
			},
			{
				// In a game's chat and the Workshop too (Trevor, 2026-12-25).
				id: 'blocking',
				icon: 'block',
				title: 'showcase.blocking',
				line: 'showcase.blockingLine',
				target: { page: '/friends' }
			},
			{
				// Said where people read what is allowed (Trevor, 2026-12-25).
				id: 'stopped-words',
				icon: 'protected',
				title: 'showcase.stoppedWords',
				line: 'showcase.stoppedWordsLine',
				target: { page: '/terms' }
			},
			{
				// The window opens as a picture is chosen (Trevor, 2026-12-25).
				id: 'picture-check',
				icon: 'account',
				title: 'showcase.pictureCheck',
				line: 'showcase.pictureCheckLine',
				target: { page: '/profile' }
			},
			{
				// One list for everyone (Trevor, 2026-12-23).
				id: 'forum',
				icon: 'forum',
				title: 'showcase.forum',
				line: 'showcase.forumLine',
				target: { page: '/forum' }
			},
			{
				// One board for every request (Trevor, 2026-12-25): two of them are in its sample posts.
				id: 'app-requests',
				icon: 'report',
				title: 'showcase.requests',
				line: 'showcase.requestsLine',
				target: { page: '/forum' }
			},
			{
				// Chats with friends and groups, outside a game (Trevor, 2026-12-22).
				id: 'messages',
				icon: 'messages',
				title: 'showcase.messages',
				line: 'showcase.messagesLine',
				target: { page: '/messages' }
			},
			{
				// Kept at hand in any chat, a room's too (Trevor, 2026-12-22).
				id: 'pinned-messages',
				icon: 'pinFace',
				title: 'showcase.pins',
				line: 'showcase.pinsLine',
				target: { page: '/messages' }
			},
			{
				id: 'answer-rulings',
				icon: 'faq',
				title: 'showcase.answerRulings',
				line: 'showcase.answerRulingsLine',
				target: { page: '/rulings' }
			},
			{
				id: 'groups',
				icon: 'groups',
				title: 'showcase.groups',
				line: 'showcase.groupsLine',
				target: { page: '/groups' }
			},
			{
				// A group's chat in channels, sorted under headings, on its own screen (plan M215).
				id: 'group-channels',
				icon: 'asksNumber',
				title: 'showcase.groupChannels',
				line: 'showcase.groupChannelsLine',
				target: { page: '/groups' }
			},
			{
				// Calls a group's members join outside a game (plan M215).
				id: 'voice-channels',
				icon: 'sound',
				title: 'showcase.voiceChannels',
				line: 'showcase.voiceChannelsLine',
				target: { page: '/groups' }
			},
			{
				// A vote on nights, games or anything else, on a group's own page.
				id: 'group-polls',
				icon: 'charts',
				title: 'showcase.polls',
				line: 'showcase.pollsLine',
				target: { page: '/groups' }
			},
			{
				// A group's or public game's rules, accepted before joining (plan M128).
				id: 'join-rules',
				icon: 'groups',
				title: 'showcase.joinRules',
				line: 'showcase.joinRulesLine',
				target: { page: '/groups' }
			},
			{
				// Join game's Private tab: Coming up and Schedule (plan M117).
				id: 'scheduled',
				icon: 'join',
				title: 'showcase.scheduled',
				line: 'showcase.scheduledLine',
				target: { page: '/join' },
				spot: '[data-testid="schedule-game"]'
			},
			{
				// The open games feed other sites read: the games on Join game's Public tab; the FAQ
				// gives its address (plan M199).
				id: 'open-games-feed',
				icon: 'share',
				title: 'showcase.openGamesFeed',
				line: 'showcase.openGamesFeedLine',
				target: { page: '/join' },
				spot: '[role="tab"][data-value="public"]'
			},
			{
				// On Join game's Public tab (plan M173).
				id: 'game-alerts',
				icon: 'alerts',
				title: 'showcase.gameAlerts',
				line: 'showcase.gameAlertsLine',
				target: { page: '/join' },
				spot: '[role="tab"][data-value="public"]'
			},
			{
				id: 'games-history',
				icon: 'history',
				title: 'showcase.gamesHistory',
				line: 'showcase.gamesHistoryLine',
				target: { page: '/history' }
			},
			{
				id: 'account',
				icon: 'account',
				title: 'showcase.account',
				line: 'showcase.accountLine',
				target: { page: '/account' }
			},
			{
				// At the foot of the menu, on every page with one (Trevor, 2026-12-23).
				id: 'switch-accounts',
				icon: 'accounts',
				title: 'showcase.switchAccounts',
				line: 'showcase.switchAccountsLine',
				target: { page: '/account' }
			},
			{
				// Settings > Streaming (plan M175); Join game's code is one of the things it covers.
				id: 'streamer-mode',
				icon: 'stream',
				title: 'showcase.streamerMode',
				line: 'showcase.streamerModeLine',
				target: { page: '/join' }
			},
			{
				// Installing the app, and the program that hosts calls (2026-12-25).
				id: 'downloads',
				icon: 'download',
				title: 'showcase.downloads',
				line: 'showcase.downloadsLine',
				target: { page: '/downloads' }
			},
			{
				// The screen as the app opens, the menu's button and About's choice of when (Trevor, 2026-12-26).
				id: 'app-updates',
				icon: 'refresh',
				title: 'showcase.appUpdates',
				line: 'showcase.appUpdatesLine',
				target: { page: '/about' },
				spot: '[data-testid="check-updates"]'
			},
			{
				// The details for a problem report (Trevor, 2026-12-26).
				id: 'diagnostics',
				icon: 'diagnostics',
				title: 'showcase.diagnostics',
				line: 'showcase.diagnosticsLine',
				target: { page: '/diagnostics' }
			},
			{
				// A site of its own (worker/status/), linked from About and the menu (Trevor, 2026-12-26).
				id: 'status',
				icon: 'status',
				title: 'showcase.status',
				line: 'showcase.statusLine',
				target: { page: '/about' },
				spot: '[data-testid="status-link"]'
			},
			{
				// Posts and videos from the admins (Trevor, 2026-12-27).
				id: 'news',
				icon: 'news',
				title: 'showcase.news',
				line: 'showcase.newsLine',
				target: { page: '/news' }
			}
		]
	}
];
