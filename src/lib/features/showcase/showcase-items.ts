import type { MessageKey } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { FramePage } from '#lib/features/shell/app-frame.ts';
import type { PaneView } from '#lib/features/room/side-pane.svelte.ts';

/**
 * The Features page's list (plan M95, Trevor 2026-12-16: "one page people can go to to see all
 * the features"): each row opens a place in the real app beside it, a view of the demo game
 * or a page of the menu, so the page never shows anything the app doesn't.
 */
export type ShowcaseTarget =
	{ demo: 'day' | 'over'; view: PaneView | 'board' } | { page: FramePage };

export interface ShowcaseItem {
	id: string;
	icon: IconSlot;
	title: MessageKey;
	line: MessageKey;
	target: ShowcaseTarget;
}

export interface ShowcaseGroup {
	id: string;
	title: MessageKey;
	items: readonly ShowcaseItem[];
}

export const SHOWCASE_GROUPS: readonly ShowcaseGroup[] = [
	{
		id: 'game',
		title: 'showcase.groupGame',
		items: [
			{
				id: 'grimoire',
				icon: 'grimoire',
				title: 'showcase.grimoire',
				line: 'showcase.grimoireLine',
				target: { demo: 'day', view: 'board' }
			},
			{
				id: 'night',
				icon: 'night',
				title: 'showcase.night',
				line: 'showcase.nightLine',
				target: { demo: 'day', view: 'night' }
			},
			{
				id: 'day',
				icon: 'day',
				title: 'showcase.day',
				line: 'showcase.dayLine',
				target: { demo: 'day', view: 'day' }
			},
			{
				id: 'day-timer',
				icon: 'timer',
				title: 'showcase.dayTimer',
				line: 'showcase.dayTimerLine',
				target: { demo: 'day', view: 'board' }
			},
			{
				id: 'phone-votes',
				icon: 'vote',
				title: 'showcase.phoneVotes',
				line: 'showcase.phoneVotesLine',
				target: { demo: 'day', view: 'board' }
			},
			{
				id: 'script-night',
				icon: 'asList',
				title: 'showcase.scriptNight',
				line: 'showcase.scriptNightLine',
				target: { demo: 'day', view: 'night' }
			},
			{
				id: 'step-talk',
				icon: 'mic',
				title: 'showcase.stepTalk',
				line: 'showcase.stepTalkLine',
				target: { demo: 'day', view: 'night' }
			},
			{
				id: 'night-info',
				icon: 'showToPlayer',
				title: 'showcase.nightInfo',
				line: 'showcase.nightInfoLine',
				target: { demo: 'day', view: 'night' }
			},
			{
				id: 'votes',
				icon: 'vote',
				title: 'showcase.votes',
				line: 'showcase.votesLine',
				target: { demo: 'day', view: 'votes' }
			},
			{
				id: 'bluffs',
				icon: 'demon',
				title: 'showcase.bluffs',
				line: 'showcase.bluffsLine',
				target: { demo: 'day', view: 'bluffs' }
			},
			{
				id: 'script',
				icon: 'script',
				title: 'showcase.script',
				line: 'showcase.scriptLine',
				target: { demo: 'day', view: 'script' }
			},
			{
				id: 'players',
				icon: 'players',
				title: 'showcase.players',
				line: 'showcase.playersLine',
				target: { demo: 'day', view: 'players' }
			},
			{
				id: 'chat',
				icon: 'messages',
				title: 'showcase.chat',
				line: 'showcase.chatLine',
				target: { demo: 'day', view: 'chat' }
			},
			{
				id: 'call',
				icon: 'callOpen',
				title: 'showcase.call',
				line: 'showcase.callLine',
				target: { demo: 'day', view: 'call' }
			},
			{
				id: 'private-talks',
				icon: 'lock',
				title: 'showcase.privateTalks',
				line: 'showcase.privateTalksLine',
				target: { demo: 'day', view: 'players' }
			},
			{
				id: 'captions',
				icon: 'mic',
				title: 'showcase.captions',
				line: 'showcase.captionsLine',
				target: { page: '/room' }
			},
			{
				id: 'signing',
				icon: 'camera',
				title: 'showcase.signing',
				line: 'showcase.signingLine',
				target: { page: '/room' }
			},
			{
				id: 'raise-hand',
				icon: 'callHand',
				title: 'showcase.raiseHand',
				line: 'showcase.raiseHandLine',
				target: { demo: 'day', view: 'players' }
			},
			{
				id: 'notes',
				icon: 'notes',
				title: 'showcase.notes',
				line: 'showcase.notesLine',
				target: { demo: 'day', view: 'notes' }
			},
			{
				id: 'history',
				icon: 'history',
				title: 'showcase.history',
				line: 'showcase.historyLine',
				target: { demo: 'day', view: 'history' }
			},
			{
				id: 'seats',
				icon: 'arrange',
				title: 'showcase.seats',
				line: 'showcase.seatsLine',
				target: { demo: 'day', view: 'seats' }
			},
			{
				id: 'sounds',
				icon: 'sound',
				title: 'showcase.sounds',
				line: 'showcase.soundsLine',
				target: { demo: 'day', view: 'sounds' }
			},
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
				target: { demo: 'day', view: 'theme' }
			},
			{
				id: 'over',
				icon: 'feedback',
				title: 'showcase.over',
				line: 'showcase.overLine',
				target: { demo: 'over', view: 'board' }
			}
		]
	},
	{
		id: 'before',
		title: 'showcase.groupBefore',
		items: [
			{
				id: 'room',
				icon: 'room',
				title: 'showcase.room',
				line: 'showcase.roomLine',
				target: { page: '/room' }
			},
			{
				id: 'noise-removal',
				icon: 'mic',
				title: 'showcase.noise',
				line: 'showcase.noiseLine',
				target: { page: '/room' }
			},
			{
				id: 'microphone-sensitivity',
				icon: 'mic',
				title: 'showcase.sensitivity',
				line: 'showcase.sensitivityLine',
				target: { page: '/room' }
			},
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
				target: { page: '/new' }
			},
			{
				// Host: The app, in Bella's voice (Trevor, 2026-12-17 and 2026-12-23).
				id: 'narrator',
				icon: 'soundPlay',
				title: 'showcase.narrator',
				line: 'showcase.narratorLine',
				target: { page: '/new' }
			},
			{
				id: 'imposter',
				icon: 'players',
				title: 'showcase.imposter',
				line: 'showcase.imposterLine',
				target: { page: '/imposter' }
			},
			{
				id: 'undercover',
				icon: 'players',
				title: 'showcase.undercover',
				line: 'showcase.undercoverLine',
				target: { page: '/undercover' }
			},
			{
				id: 'spyfall',
				icon: 'players',
				title: 'showcase.spyfall',
				line: 'showcase.spyfallLine',
				target: { page: '/spyfall' }
			},
			{
				id: 'insider',
				icon: 'players',
				title: 'showcase.insider',
				line: 'showcase.insiderLine',
				target: { page: '/insider' }
			},
			{
				id: 'werewords',
				icon: 'players',
				title: 'showcase.werewords',
				line: 'showcase.werewordsLine',
				target: { page: '/werewords' }
			},
			{
				id: 'crooked-council',
				icon: 'players',
				title: 'showcase.crookedCouncil',
				line: 'showcase.crookedCouncilLine',
				target: { page: '/crooked-council' }
			},
			{
				id: 'dry-county',
				icon: 'players',
				title: 'showcase.dryCounty',
				line: 'showcase.dryCountyLine',
				target: { page: '/dry-county' }
			},
			{
				id: 'fake-artist',
				icon: 'players',
				title: 'showcase.fakeArtist',
				line: 'showcase.fakeArtistLine',
				target: { page: '/fake-artist' }
			},
			{
				id: 'heads-up',
				icon: 'players',
				title: 'showcase.headsUp',
				line: 'showcase.headsUpLine',
				target: { page: '/heads-up' }
			},
			{
				id: 'sounds-fishy',
				icon: 'players',
				title: 'showcase.soundsFishy',
				line: 'showcase.soundsFishyLine',
				target: { page: '/sounds-fishy' }
			},
			{
				id: 'one-night',
				icon: 'players',
				title: 'showcase.oneNight',
				line: 'showcase.oneNightLine',
				target: { page: '/one-night' }
			},
			{
				id: 'cheese-thief',
				icon: 'players',
				title: 'showcase.cheeseThief',
				line: 'showcase.cheeseThiefLine',
				target: { page: '/cheese-thief' }
			},
			{
				id: 'two-rooms',
				icon: 'players',
				title: 'showcase.twoRooms',
				line: 'showcase.twoRoomsLine',
				target: { page: '/two-rooms' }
			},
			{
				id: 'join',
				icon: 'join',
				title: 'showcase.join',
				line: 'showcase.joinLine',
				target: { page: '/join' }
			},
			{
				// Join game's Private tab: Coming up and Schedule (plan M117).
				id: 'scheduled',
				icon: 'join',
				title: 'showcase.scheduled',
				line: 'showcase.scheduledLine',
				target: { page: '/join' }
			},
			{
				id: 'groups',
				icon: 'groups',
				title: 'showcase.groups',
				line: 'showcase.groupsLine',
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
				id: 'scripts',
				icon: 'search',
				title: 'showcase.scripts',
				line: 'showcase.scriptsLine',
				target: { page: '/scripts' }
			},
			{
				// Collections or Custom, and one Import box (2026-12-22).
				id: 'import',
				icon: 'uploadFile',
				title: 'showcase.import',
				line: 'showcase.importLine',
				target: { page: '/new' }
			},
			{
				// Rules inside a script, on with it (2026-12-22).
				id: 'script-rules',
				icon: 'fabled',
				title: 'showcase.scriptRules',
				line: 'showcase.scriptRulesLine',
				target: { page: '/build-script' }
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
				id: 'file-guide',
				icon: 'fileGuide',
				title: 'showcase.fileGuide',
				line: 'showcase.fileGuideLine',
				target: { page: '/workshop/guide' }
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
				// The Share window on an item's page (Trevor, 2026-12-22, mockups-13).
				id: 'private-sharing',
				icon: 'share',
				title: 'showcase.privateSharing',
				line: 'showcase.privateSharingLine',
				target: { page: '/workshop/mine' }
			},
			{
				// Every publish says whether AI was used (Trevor, 2026-12-22, mockups-14 A).
				id: 'ai-use',
				icon: 'info',
				title: 'showcase.aiUse',
				line: 'showcase.aiUseLine',
				target: { page: '/scripts' }
			},
			{
				id: 'library',
				icon: 'library',
				title: 'showcase.library',
				line: 'showcase.libraryLine',
				target: { page: '/library' }
			},
			{
				// Added in Settings > Icons; kept and listed in the Library (2026-12-17).
				id: 'art',
				icon: 'appearance',
				title: 'showcase.art',
				line: 'showcase.artLine',
				target: { page: '/library' }
			},
			{
				// Found in Search and added in Settings > Sound (2026-12-18).
				id: 'sound-packs',
				icon: 'sound',
				title: 'showcase.soundPacks',
				line: 'showcase.soundPacksLine',
				target: { page: '/scripts' }
			},
			{
				// Info token sets (2026-12-18): from the Workshop or a file, several in play a game.
				id: 'card-sets',
				icon: 'info',
				title: 'showcase.cardSets',
				line: 'showcase.cardSetsLine',
				target: { page: '/info-tokens' }
			}
		]
	},
	{
		id: 'create',
		title: 'showcase.groupCreate',
		items: [
			{
				id: 'build-script',
				icon: 'buildScript',
				title: 'showcase.buildScript',
				line: 'showcase.buildScriptLine',
				target: { page: '/build-script' }
			},
			{
				// A style or a font for each part, for a script of one's own (2026-12-22).
				id: 'script-fonts',
				icon: 'fonts',
				title: 'showcase.scriptFonts',
				line: 'showcase.scriptFontsLine',
				target: { page: '/build-script' }
			},
			{
				id: 'build-character',
				icon: 'buildCharacter',
				title: 'showcase.buildCharacter',
				line: 'showcase.buildCharacterLine',
				target: { page: '/build-character' }
			},
			{
				id: 'build-mode',
				icon: 'buildMode',
				title: 'showcase.buildMode',
				line: 'showcase.buildModeLine',
				target: { page: '/build-mode' }
			},
			{
				// What a game holds, in the Game designer (M136).
				id: 'game-contents',
				icon: 'players',
				title: 'showcase.gameContents',
				line: 'showcase.gameContentsLine',
				target: { page: '/build-mode' }
			},
			{
				// How many of each character type are dealt, a rule for each, in the Game designer.
				id: 'deal-designer',
				icon: 'deal',
				title: 'showcase.dealDesigner',
				line: 'showcase.dealDesignerLine',
				target: { page: '/build-mode' }
			},
			{
				// A game of elections, changed on its own board in the Game designer.
				id: 'election-designer',
				icon: 'nominator',
				title: 'showcase.electionDesigner',
				line: 'showcase.electionDesignerLine',
				target: { page: '/build-mode' }
			},
			{
				// A one night game, its night a row of role cards in the Game designer.
				id: 'night-designer',
				icon: 'night',
				title: 'showcase.nightDesigner',
				line: 'showcase.nightDesignerLine',
				target: { page: '/build-mode' }
			},
			{
				// A secret word game, made from the cards its players are dealt in the Game designer.
				id: 'word-designer',
				icon: 'glossary',
				title: 'showcase.wordDesigner',
				line: 'showcase.wordDesignerLine',
				target: { page: '/build-mode' }
			},
			{
				// Games of questions, places, quick guesses, made-up answers and two rooms, changed on the
				// screens of a round in the Game designer.
				id: 'round-designer',
				icon: 'timer',
				title: 'showcase.roundDesigner',
				line: 'showcase.roundDesignerLine',
				target: { page: '/build-mode' }
			},
			{
				// A game's own tests, run in the Game designer (M100).
				id: 'game-tests',
				icon: 'check',
				title: 'showcase.gameTests',
				line: 'showcase.gameTestsLine',
				target: { page: '/build-mode' }
			},
			{
				id: 'info-tokens',
				icon: 'info',
				title: 'showcase.infoTokens',
				line: 'showcase.infoTokensLine',
				target: { page: '/info-tokens' }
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
			}
		]
	},
	{
		id: 'you',
		title: 'showcase.groupYou',
		items: [
			{
				id: 'games-history',
				icon: 'history',
				title: 'showcase.gamesHistory',
				line: 'showcase.gamesHistoryLine',
				target: { page: '/history' }
			},
			{
				// Sets from the Workshop, kept in the Library; earned ones show in the Profile
				// (Trevor, 2026-12-18).
				id: 'achievements',
				icon: 'achievement',
				title: 'showcase.achievements',
				line: 'showcase.achievementsLine',
				target: { page: '/library' }
			},
			{
				// Saved from your own colours in Settings, or from the Workshop (Trevor, 2026-12-22).
				id: 'shared-themes',
				icon: 'appearance',
				title: 'showcase.sharedThemes',
				line: 'showcase.sharedThemesLine',
				target: { page: '/library' }
			},
			{
				// Your own pictures for the clock a nomination's vote shows (Trevor, 2026-12-22).
				id: 'nomination-clocks',
				icon: 'timer',
				title: 'showcase.nominationClocks',
				line: 'showcase.nominationClocksLine',
				target: { page: '/library' }
			},
			{
				// Workshop items worn round your seat, picked in the Profile (Trevor, 2026-12-18).
				id: 'laurels',
				icon: 'laurel',
				title: 'showcase.laurels',
				line: 'showcase.laurelsLine',
				target: { page: '/library' }
			},
			{
				// A screen as the app opens, 5 seconds at most, and the menu's button (Trevor, 2026-12-23).
				id: 'app-updates',
				icon: 'refresh',
				title: 'showcase.appUpdates',
				line: 'showcase.appUpdatesLine',
				target: { page: '/about' }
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
				id: 'friends',
				icon: 'friends',
				title: 'showcase.friends',
				line: 'showcase.friendsLine',
				target: { page: '/friends' }
			},
			{
				id: 'profile',
				icon: 'profile',
				title: 'showcase.profile',
				line: 'showcase.profileLine',
				target: { page: '/profile' }
			},
			{
				id: 'account',
				icon: 'account',
				title: 'showcase.account',
				line: 'showcase.accountLine',
				target: { page: '/account' }
			},
			{
				id: 'api-keys',
				icon: 'account',
				title: 'showcase.apiKeys',
				line: 'showcase.apiKeysLine',
				target: { page: '/account/api-keys' }
			}
		]
	}
];
