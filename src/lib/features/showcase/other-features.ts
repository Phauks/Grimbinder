import { PEOPLE_FEATURES } from './people-features.ts';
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
				// On Home until a first game, and always on the FAQ (plan M223).
				id: 'tour',
				icon: 'resume',
				title: 'showcase.tour',
				line: 'showcase.tourLine',
				target: { page: '/faq' },
				spot: '[data-testid="take-tour"]'
			},
			{
				id: 'new',
				icon: 'add',
				title: 'showcase.newGame',
				line: 'showcase.newGameLine',
				target: { page: '/new-game' }
			},
			{
				id: 'how-to-win',
				icon: 'feedback',
				title: 'showcase.howToWin',
				line: 'showcase.howToWinLine',
				target: { page: '/new-game' },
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
				target: { page: '/workshop/search' }
			},
			{
				// Trevor, 2026-12-31, picked "A: How It Fits Together" (plan M223).
				id: 'how-it-fits',
				icon: 'info',
				title: 'showcase.fits',
				line: 'showcase.fitsLine',
				target: { page: '/workshop/how-it-fits-together' }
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
				target: { page: '/workshop/my-items/your-statistics' }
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
				target: { page: '/workshop/search' }
			},
			{
				id: 'collections',
				icon: 'bundle',
				title: 'showcase.collections',
				line: 'showcase.collectionsLine',
				target: { page: '/workshop/search' },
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
				target: { page: '/workshop/search' }
			},
			{
				id: 'my-items',
				icon: 'publish',
				title: 'showcase.myItems',
				line: 'showcase.myItemsLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// On an item's page, and Team on the Account page (Trevor, 2026-12-22).
				id: 'collaborators',
				icon: 'accounts',
				title: 'showcase.collaborators',
				line: 'showcase.collaboratorsLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// The Game designer with an item's shared draft open (plan M214, Trevor, 2026-12-27).
				id: 'edit-together',
				icon: 'edit',
				title: 'showcase.editTogether',
				line: 'showcase.editTogetherLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// Beside that draft: a group's voice channel, or a call of the item's people (plan M215).
				id: 'call-beside-editor',
				icon: 'sound',
				title: 'showcase.besideCall',
				line: 'showcase.besideCallLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// The Share window on an item's page (Trevor, 2026-12-22, mockups-13).
				id: 'private-sharing',
				icon: 'share',
				title: 'showcase.privateSharing',
				line: 'showcase.privateSharingLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// On the Publish dialog and an item's page (Trevor, 2026-12-24, mockups-15 B).
				id: 'item-pictures',
				icon: 'scanPictures',
				title: 'showcase.itemPictures',
				line: 'showcase.itemPicturesLine',
				target: { page: '/workshop/search' }
			},
			{
				// On the Publish dialog and an item's page (Trevor, 2026-12-26, "Credit every part, as drawn").
				id: 'item-credits',
				icon: 'players',
				title: 'showcase.itemCredits',
				line: 'showcase.itemCreditsLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// On the Publish dialog and the Versions tab (Trevor, 2026-12-24, mockups-15).
				id: 'version-numbers',
				icon: 'refresh',
				title: 'showcase.versionNumbers',
				line: 'showcase.versionNumbersLine',
				target: { page: '/workshop/my-items' }
			},
			{
				// On an item's Versions tab, and from Update (Trevor, 2026-12-27).
				id: 'compare-versions',
				icon: 'changes',
				title: 'showcase.compareVersions',
				line: 'showcase.compareVersionsLine',
				target: { page: '/workshop/search' }
			},
			{
				// Every publish says whether AI was used (Trevor, 2026-12-22, mockups-14 A).
				id: 'ai-use',
				icon: 'info',
				title: 'showcase.aiUse',
				line: 'showcase.aiUseLine',
				target: { page: '/workshop/search' },
				spot: '[data-testid="more-filters"]'
			},
			{
				// Another site's scripts in Search, as a Workshop item (Trevor, 2026-12-24).
				id: 'connectors',
				icon: 'connector',
				title: 'showcase.connectors',
				line: 'showcase.connectorsLine',
				target: { page: '/workshop/search' },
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
				target: { page: '/workshop/file-guide' }
			},
			{
				id: 'library',
				icon: 'library',
				title: 'showcase.library',
				line: 'showcase.libraryLine',
				target: { page: '/library' }
			},
			{
				// Pieces as they lay, kept from a room's open table or an import (plan M254).
				id: 'saved-tables',
				icon: 'deal',
				title: 'showcase.savedTables',
				line: 'showcase.savedTablesLine',
				target: { page: '/library' }
			},
			{
				// A game's cards and tokens to print, or as a table for Tabletop Simulator, from its
				// ⋯ (2026-12-25; printing 2027-01-01, plan M258).
				id: 'print-export',
				icon: 'print',
				title: 'showcase.printExport',
				line: 'showcase.printExportLine',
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
				// A Steam link, or Tabletop Simulator's own folder (Trevor, 2027-01-01).
				id: 'table-get',
				icon: 'download',
				title: 'showcase.tableGet',
				line: 'showcase.tableGetLine',
				target: { page: '/import-table' }
			},
			{
				// Collections or Custom, and one Import box (2026-12-22).
				id: 'import',
				icon: 'uploadFile',
				title: 'showcase.import',
				line: 'showcase.importLine',
				target: { page: '/new-game' },
				spot: '[data-testid="script-side"]'
			},
			{
				// A Bloodstar script keeps its almanacs and credit (2026-12-25).
				id: 'almanacs',
				icon: 'glossary',
				title: 'showcase.almanacs',
				line: 'showcase.almanacsLine',
				target: { page: '/new-game' },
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
				target: { page: '/script-builder' }
			},
			{
				// Rules inside a script, on with it (2026-12-22).
				id: 'script-rules',
				icon: 'fabled',
				title: 'showcase.scriptRules',
				line: 'showcase.scriptRulesLine',
				target: { page: '/script-builder' },
				spot: '[data-testid="builder-rules"]'
			},
			{
				// A style or a font for each part, for a script of one's own (2026-12-22).
				id: 'script-fonts',
				icon: 'fonts',
				title: 'showcase.scriptFonts',
				line: 'showcase.scriptFontsLine',
				target: { page: '/script-builder' },
				spot: '[data-testid="builder-fonts"]'
			},
			{
				id: 'build-character',
				icon: 'buildCharacter',
				title: 'showcase.buildCharacter',
				line: 'showcase.buildCharacterLine',
				target: { page: '/character-builder' }
			},
			{
				id: 'character-icon',
				icon: 'appearance',
				title: 'showcase.characterIcon',
				line: 'showcase.characterIconLine',
				target: { page: '/character-builder' },
				spot: '[data-testid="character-icon"]'
			},
			{
				id: 'build-background',
				icon: 'background',
				title: 'showcase.buildBackground',
				line: 'showcase.buildBackgroundLine',
				target: { page: '/background-builder' }
			},
			{
				id: 'build-laurel',
				icon: 'laurel',
				title: 'showcase.buildLaurel',
				line: 'showcase.buildLaurelLine',
				target: { page: '/laurel-builder' }
			},
			{
				id: 'build-game',
				icon: 'buildMode',
				title: 'showcase.buildMode',
				line: 'showcase.buildModeLine',
				target: { page: '/game-designer' }
			},
			{
				// A game of one's own cards, tokens and dice, moved by hand (plan M254).
				id: 'build-table',
				icon: 'deal',
				title: 'showcase.buildTable',
				line: 'showcase.buildTableLine',
				target: { page: '/game-designer' }
			},
			{
				// What a game holds, in the Game designer (M136).
				id: 'game-contents',
				icon: 'players',
				title: 'showcase.gameContents',
				line: 'showcase.gameContentsLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="step.setup"]'
			},
			{
				// A game's own rock paper scissors, bids and the like (M247).
				id: 'choice-designer',
				icon: 'hide',
				title: 'showcase.choiceDesigner',
				line: 'showcase.choiceDesignerLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="step.day"]'
			},
			{
				// How many of each character type are dealt, a rule for each, in the Game designer.
				id: 'deal-designer',
				icon: 'deal',
				title: 'showcase.dealDesigner',
				line: 'showcase.dealDesignerLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="step.setup"]'
			},
			{
				// Lives, money and other numbers a game keeps for each player (M177).
				id: 'player-stats',
				icon: 'favourite',
				title: 'showcase.playerStats',
				line: 'showcase.playerStatsLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="step.setup"]'
			},
			{
				// A game of elections, changed on its own board in the Game designer.
				id: 'election-designer',
				icon: 'nominator',
				title: 'showcase.electionDesigner',
				line: 'showcase.electionDesignerLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// A one night game, its night a row of role cards in the Game designer.
				id: 'night-designer',
				icon: 'night',
				title: 'showcase.nightDesigner',
				line: 'showcase.nightDesignerLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="step.night"]'
			},
			{
				// How the app reads a game's night aloud, paced by its designer.
				id: 'narrator-pauses',
				icon: 'sound',
				title: 'showcase.narratorPauses',
				line: 'showcase.narratorPausesLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="step.night"]'
			},
			{
				// A secret word game, made from the cards its players are dealt in the Game designer.
				id: 'word-designer',
				icon: 'glossary',
				title: 'showcase.wordDesigner',
				line: 'showcase.wordDesignerLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// Games of questions, places, quick guesses, made-up answers, tricks and two rooms, changed on
				// the screens of a round in the Game designer.
				id: 'round-designer',
				icon: 'timer',
				title: 'showcase.roundDesigner',
				line: 'showcase.roundDesignerLine',
				target: { page: '/game-designer' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// A game's own tests, run in the Game designer (M100).
				id: 'game-tests',
				icon: 'check',
				title: 'showcase.gameTests',
				line: 'showcase.gameTestsLine',
				target: { page: '/game-designer' },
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
				target: { page: '/spaces' }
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
				target: { page: '/workshop/search' },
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
				id: 'webhooks',
				icon: 'api',
				title: 'showcase.webhooks',
				line: 'showcase.webhooksLine',
				target: { page: '/account/webhooks' }
			},
			{
				id: 'api',
				icon: 'api',
				title: 'showcase.api',
				line: 'showcase.apiLine',
				target: { page: '/developer-api' }
			},
			{
				// Discord, OBS Studio and the rest, each with its settings beside it (2026-12-31).
				id: 'extensions',
				icon: 'extensions',
				title: 'showcase.extensions',
				line: 'showcase.extensionsLine',
				target: { page: '/extensions' }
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
				// The icon on every page's bar (Trevor, 2026-12-28, "E: Expanding icon").
				id: 'app-search',
				icon: 'search',
				title: 'showcase.appSearch',
				line: 'showcase.appSearchLine',
				target: { page: '/library' },
				spot: '[data-testid="app-search-open"]'
			},
			{
				id: 'theme',
				icon: 'appearance',
				title: 'showcase.theme',
				line: 'showcase.themeLine',
				target: { demo: 'day', view: 'theme' }
			},
			{
				// The sidebar's book and the leather round the screen (M241).
				id: 'book-look',
				icon: 'appearance',
				title: 'showcase.bookLook',
				line: 'showcase.bookLookLine',
				target: { demo: 'day', view: 'theme' },
				spot: '.collapsible:has([data-testid="book-looks"]) > .head'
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
				target: { page: '/workshop/search' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Found in Search and added in Settings > Sound (2026-12-18).
				id: 'sound-packs',
				icon: 'sound',
				title: 'showcase.soundPacks',
				line: 'showcase.soundPacksLine',
				target: { page: '/workshop/search' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Word lists and questions anyone can make (2026-12-26): Library, New data pack.
				id: 'data-packs',
				icon: 'hide',
				title: 'showcase.dataPacks',
				line: 'showcase.dataPacksLine',
				target: { page: '/workshop/search' },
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
				target: { page: '/workshop/search' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Your own pictures for the clock a nomination's vote shows (Trevor, 2026-12-22).
				id: 'nomination-clocks',
				icon: 'timer',
				title: 'showcase.nominationClocks',
				line: 'showcase.nominationClocksLine',
				target: { page: '/workshop/search' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// Made in the Library or in Theme, and shared on the Workshop (plan M249).
				id: 'dice-sets',
				icon: 'roll',
				title: 'showcase.diceSets',
				line: 'showcase.diceSetsLine',
				target: { page: '/library' }
			},
			{
				// Workshop items worn round your seat, picked in the Profile (Trevor, 2026-12-18).
				id: 'laurels',
				icon: 'laurel',
				title: 'showcase.laurels',
				line: 'showcase.laurelsLine',
				target: { page: '/workshop/search' },
				spot: '[data-testid="search-kind"]'
			},
			{
				// How that laurel moves: motions from the Workshop (Trevor, 2026-12-24 and 2026-12-25).
				id: 'laurel-motions',
				icon: 'motion',
				title: 'showcase.motions',
				line: 'showcase.motionsLine',
				target: { page: '/workshop/search' },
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
				target: { page: '/use-a-code' }
			},
			{
				// The card itself, with a sample survey (Trevor, 2026-12-31: "small and easy to dismiss").
				id: 'survey',
				icon: 'feedback',
				title: 'showcase.survey',
				line: 'showcase.surveyLine',
				target: { page: '/faq' },
				spot: '[data-testid="survey-card"]'
			}
		]
	},
	PEOPLE_FEATURES
];
