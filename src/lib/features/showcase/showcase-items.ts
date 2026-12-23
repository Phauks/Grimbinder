import { foldForSearch } from '#lib/core/text/fold.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { FramePage } from '#lib/features/shell/app-frame.ts';
import type { PaneView } from '#lib/features/room/side-pane.svelte.ts';

/**
 * The Features page's list (plan M95, Trevor 2026-12-16: "one page people can go to to see all
 * the features"): each row opens a place in the real app beside it, a view of the demo game
 * or a page of the menu, so the page never shows anything the app doesn't. In eight groups
 * since M169 (Trevor, 2026-12-23, picked A).
 */
export type ShowcaseTarget =
	{ demo: 'day' | 'over'; view: PaneView | 'board' } | { page: FramePage };

export interface ShowcaseItem {
	id: string;
	icon: IconSlot;
	title: MessageKey;
	line: MessageKey;
	target: ShowcaseTarget;
	/**
	 * Where on that screen the feature is, as a CSS selector: ringed in gold. A view of the
	 * game's pane rings its tab without one (`spotOf`).
	 */
	spot?: string;
}

export interface ShowcaseGroup {
	id: string;
	icon: IconSlot;
	/** One word, for the rail. */
	label: MessageKey;
	/** Its full name, for the phone's drop-down and a search result. */
	title: MessageKey;
	items: readonly ShowcaseItem[];
}

export const SHOWCASE_GROUPS: readonly ShowcaseGroup[] = [
	{
		id: 'run',
		icon: 'grimoire',
		label: 'showcase.shortRun',
		title: 'showcase.groupRun',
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
				id: 'script-night',
				icon: 'asList',
				title: 'showcase.scriptNight',
				line: 'showcase.scriptNightLine',
				target: { demo: 'day', view: 'night' },
				spot: '[data-testid="night-list"]'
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
				target: { demo: 'day', view: 'board' },
				spot: '[data-testid="day-timer"]'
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
				id: 'step-talk',
				icon: 'mic',
				title: 'showcase.stepTalk',
				line: 'showcase.stepTalkLine',
				target: { demo: 'day', view: 'night' },
				spot: '[data-testid="pane-night"] [data-step]:nth-of-type(2)'
			},
			{
				id: 'over',
				icon: 'feedback',
				title: 'showcase.over',
				line: 'showcase.overLine',
				target: { demo: 'over', view: 'board' },
				spot: '[data-testid="game-over"]'
			},
			{
				id: 'narrator',
				icon: 'sound',
				title: 'showcase.narrator',
				line: 'showcase.narratorLine',
				target: { page: '/new' },
				spot: 'section:has([data-testid="host-hint"])'
			},
			{
				// Its own page needs a campaign under way.
				id: 'campaigns',
				icon: 'history',
				title: 'showcase.campaigns',
				line: 'showcase.campaignsLine',
				target: { page: '/new' },
				spot: '[data-testid="modes-and-rules"]'
			},
			{
				// Its own page needs two games side by side.
				id: 'towns',
				icon: 'publicTown',
				title: 'showcase.towns',
				line: 'showcase.townsLine',
				target: { page: '/new' },
				spot: '[data-testid="modes-and-rules"]'
			}
		]
	},
	{
		id: 'play',
		icon: 'players',
		label: 'showcase.shortPlay',
		title: 'showcase.groupPlay',
		items: [
			{
				// A player's screen needs a room to be in, which the demo never opens.
				id: 'own-screen',
				icon: 'script',
				title: 'showcase.ownScreen',
				line: 'showcase.ownScreenLine',
				target: { page: '/join' },
				spot: '[data-testid="join-as-player"]'
			},
			{
				id: 'join',
				icon: 'join',
				title: 'showcase.join',
				line: 'showcase.joinLine',
				target: { page: '/join' }
			},
			{
				id: 'phone-votes',
				icon: 'vote',
				title: 'showcase.phoneVotes',
				line: 'showcase.phoneVotesLine',
				target: { demo: 'day', view: 'day' },
				spot: '[data-testid="votes-needed"]'
			},
			{
				id: 'night-info',
				icon: 'showToPlayer',
				title: 'showcase.nightInfo',
				line: 'showcase.nightInfoLine',
				target: { demo: 'day', view: 'night' },
				spot: '[data-testid="pane-night"] [data-step]:nth-of-type(3)'
			},
			{
				id: 'raise-hand',
				icon: 'callHand',
				title: 'showcase.raiseHand',
				line: 'showcase.raiseHandLine',
				target: { demo: 'day', view: 'players' }
			},
			{
				// Public Town needs a room too.
				id: 'town',
				icon: 'publicTown',
				title: 'showcase.town',
				line: 'showcase.townLine',
				target: { page: '/join' },
				spot: 'main button[aria-haspopup="menu"]'
			},
			{
				// The recap page opens from a shared link; it is made from a finished game.
				id: 'recap',
				icon: 'share',
				title: 'showcase.recap',
				line: 'showcase.recapLine',
				target: { demo: 'over', view: 'board' },
				spot: '[data-testid="game-over"]'
			}
		]
	},
	{
		id: 'online',
		icon: 'callOpen',
		label: 'showcase.shortOnline',
		title: 'showcase.groupOnline',
		items: [
			{
				id: 'room',
				icon: 'room',
				title: 'showcase.room',
				line: 'showcase.roomLine',
				target: { page: '/room' }
			},
			{
				// The vote opens a room, which the demo never does.
				id: 'room-vote',
				icon: 'vote',
				title: 'showcase.roomVote',
				line: 'showcase.roomVoteLine',
				target: { page: '/new' },
				spot: '[data-testid="new-game-vote"]'
			},
			{
				id: 'call',
				icon: 'callOpen',
				title: 'showcase.call',
				line: 'showcase.callLine',
				target: { demo: 'day', view: 'call' }
			},
			{
				id: 'chat',
				icon: 'messages',
				title: 'showcase.chat',
				line: 'showcase.chatLine',
				target: { demo: 'day', view: 'chat' }
			},
			{
				id: 'private-talks',
				icon: 'lock',
				title: 'showcase.privateTalks',
				line: 'showcase.privateTalksLine',
				target: { demo: 'day', view: 'board' },
				spot: '[data-testid="seat"]'
			},
			{
				id: 'captions',
				icon: 'mic',
				title: 'showcase.captions',
				line: 'showcase.captionsLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
			},
			{
				id: 'signing',
				icon: 'camera',
				title: 'showcase.signing',
				line: 'showcase.signingLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
			},
			{
				id: 'noise-removal',
				icon: 'mic',
				title: 'showcase.noise',
				line: 'showcase.noiseLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
			},
			{
				id: 'push-to-talk',
				icon: 'mic',
				title: 'showcase.pushToTalk',
				line: 'showcase.pushToTalkLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
			},
			{
				id: 'discord-call',
				icon: 'callOpen',
				title: 'showcase.discordCall',
				line: 'showcase.discordCallLine',
				target: { page: '/room' },
				spot: '[data-testid="room-call-change"]'
			}
		]
	},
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
				id: 'two-rooms',
				icon: 'players',
				title: 'showcase.twoRooms',
				line: 'showcase.twoRoomsLine',
				target: { page: '/two-rooms' }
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
				target: { page: '/scripts' },
				spot: '[data-testid="search-ai"]'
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
				// Collections or Custom, and one Import box (2026-12-22).
				id: 'import',
				icon: 'uploadFile',
				title: 'showcase.import',
				line: 'showcase.importLine',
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
				target: { page: '/build-mode' },
				spot: '[data-testid="designer-nav"] [data-section="setup.pool"]'
			},
			{
				// A game of elections, changed on its own board in the Game designer.
				id: 'election-designer',
				icon: 'nominator',
				title: 'showcase.electionDesigner',
				line: 'showcase.electionDesignerLine',
				target: { page: '/build-mode' },
				spot: '[data-testid="designer-nav"] [data-section="details"]'
			},
			{
				// A one night game, its night a row of role cards in the Game designer.
				id: 'night-designer',
				icon: 'night',
				title: 'showcase.nightDesigner',
				line: 'showcase.nightDesignerLine',
				target: { page: '/build-mode' },
				spot: '[data-testid="designer-nav"] [data-section="game.night"]'
			},
			{
				// A game's own tests, run in the Game designer (M100).
				id: 'game-tests',
				icon: 'check',
				title: 'showcase.gameTests',
				line: 'showcase.gameTestsLine',
				target: { page: '/build-mode' },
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
				id: 'api-keys',
				icon: 'account',
				title: 'showcase.apiKeys',
				line: 'showcase.apiKeysLine',
				target: { page: '/account/api-keys' }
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
				// Sets from the Workshop, kept in the Library; earned ones show in the Profile
				// (Trevor, 2026-12-18).
				id: 'achievements',
				icon: 'achievement',
				title: 'showcase.achievements',
				line: 'showcase.achievementsLine',
				target: { page: '/scripts' },
				spot: '[data-testid="search-kind"]'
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
				id: 'friends',
				icon: 'friends',
				title: 'showcase.friends',
				line: 'showcase.friendsLine',
				target: { page: '/friends' }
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
				// Join game's Private tab: Coming up and Schedule (plan M117).
				id: 'scheduled',
				icon: 'join',
				title: 'showcase.scheduled',
				line: 'showcase.scheduledLine',
				target: { page: '/join' },
				spot: '[data-testid="schedule-game"]'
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
				// A screen as the app opens, 5 seconds at most, and the menu's button (Trevor, 2026-12-23).
				id: 'app-updates',
				icon: 'refresh',
				title: 'showcase.appUpdates',
				line: 'showcase.appUpdatesLine',
				target: { page: '/about' },
				spot: '[data-testid="check-updates"]'
			}
		]
	}
];

/** What to ring for a row: its own spot, or the tab of the pane view it opens. */
export function spotOf({ spot, target }: ShowcaseItem): string | undefined {
	if (spot) return spot;
	if ('page' in target || target.view === 'board') return undefined;
	return `[role="tab"][data-value="${target.view}"]`;
}

/** The rows whose name or words hold every word typed, names first; ignores case and accents. */
export function searchShowcase(
	query: string,
	say: (key: MessageKey) => string
): readonly ShowcaseItem[] {
	const words = foldForSearch(query).split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	const holds = (text: string) => words.every((word) => text.includes(word));
	const all = SHOWCASE_GROUPS.flatMap((g) => g.items);
	const named = all.filter((i) => holds(foldForSearch(say(i.title))));
	const told = all.filter(
		(i) => !named.includes(i) && holds(foldForSearch(`${say(i.title)} ${say(i.line)}`))
	);
	return [...named, ...told];
}
