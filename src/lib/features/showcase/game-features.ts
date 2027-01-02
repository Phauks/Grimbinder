import type { ShowcaseGroup } from './showcase-items.ts';

/** The Features page's rows for a game itself: running it, playing it, and playing it online. */
export const GAME_FEATURES: readonly ShowcaseGroup[] = [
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
				icon: 'script',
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
				// Rock paper scissors, bids and the like, chosen in secret (plan M247).
				id: 'secret-choice',
				icon: 'hide',
				title: 'showcase.secretChoice',
				line: 'showcase.secretChoiceLine',
				target: { demo: 'day', view: 'votes' },
				spot: '[data-secret-choice]'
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
				id: 'move-panels',
				icon: 'movePanels',
				title: 'showcase.movePanels',
				line: 'showcase.movePanelsLine',
				target: { demo: 'day', view: 'board' },
				spot: '[data-move-panels]'
			},
			{
				id: 'pane-window',
				icon: 'openItem',
				title: 'showcase.paneWindow',
				line: 'showcase.paneWindowLine',
				target: { demo: 'day', view: 'board' },
				spot: '[data-pane-window]'
			},
			{
				id: 'close-sidebar',
				icon: 'sidebarShut',
				title: 'showcase.closeSidebar',
				line: 'showcase.closeSidebarLine',
				target: { demo: 'day', view: 'board' },
				spot: '[data-pane-shut]'
			},
			{
				id: 'character-full-screen',
				icon: 'showToPlayer',
				title: 'showcase.characterFullScreen',
				line: 'showcase.characterFullScreenLine',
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
				// Asking friends and groups how to rule (plan M159, Trevor 2026-12-23).
				id: 'rulings',
				icon: 'faq',
				title: 'showcase.rulings',
				line: 'showcase.rulingsLine',
				target: { demo: 'day', view: 'rulings' }
			},
			{
				id: 'history',
				icon: 'history',
				title: 'showcase.history',
				line: 'showcase.historyLine',
				target: { demo: 'day', view: 'history' }
			},
			{
				id: 'player-history',
				icon: 'history',
				title: 'showcase.playerHistory',
				line: 'showcase.playerHistoryLine',
				target: { demo: 'day', view: 'board' }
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
				id: 'replay',
				icon: 'stageBack',
				title: 'showcase.replay',
				line: 'showcase.replayLine',
				target: { demo: 'over', view: 'board' },
				spot: '[data-testid="history-strip"]'
			},
			{
				// A spectator's own pane has it while the game runs (plan M174).
				id: 'spectator-guesses',
				icon: 'watchers',
				title: 'showcase.spectatorGuesses',
				line: 'showcase.spectatorGuessesLine',
				target: { demo: 'over', view: 'session' },
				spot: '[data-testid="spectator-guesses"]'
			},
			{
				// The Storyteller's switch is there; a spectator then finds Follow on a player's seat.
				id: 'follow-player',
				icon: 'watchers',
				title: 'showcase.followPlayer',
				line: 'showcase.followPlayerLine',
				target: { demo: 'day', view: 'session' },
				spot: '[data-testid="menu-room-settings"]'
			},
			{
				id: 'narrator',
				icon: 'soundPlay',
				title: 'showcase.narrator',
				line: 'showcase.narratorLine',
				target: { page: '/new-game' },
				spot: 'section:has([data-testid="host-hint"])'
			},
			{
				// Its own page needs a campaign under way.
				id: 'campaigns',
				icon: 'history',
				title: 'showcase.campaigns',
				line: 'showcase.campaignsLine',
				target: { page: '/new-game' },
				spot: '[data-testid="modes-and-rules"]'
			},
			{
				// Its own page needs two games side by side.
				id: 'towns',
				icon: 'publicTown',
				title: 'showcase.towns',
				line: 'showcase.townsLine',
				target: { page: '/new-game' },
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
				target: { page: '/join-game' },
				spot: '[data-testid="join-as-player"]'
			},
			{
				id: 'join',
				icon: 'join',
				title: 'showcase.join',
				line: 'showcase.joinLine',
				target: { page: '/join-game' }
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
				id: 'screens',
				icon: 'shareScreen',
				title: 'showcase.screens',
				line: 'showcase.screensLine',
				target: { demo: 'day', view: 'call' }
			},
			{
				id: 'reactions',
				icon: 'react',
				title: 'showcase.reactions',
				line: 'showcase.reactionsLine',
				target: { demo: 'day', view: 'call' }
			},
			{
				// Public Town needs a room too.
				id: 'town',
				icon: 'publicTown',
				title: 'showcase.town',
				line: 'showcase.townLine',
				target: { page: '/join-game' },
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
				// Cards and tokens moved by hand, for a game the app doesn't play (plan M204).
				id: 'open-table',
				icon: 'deal',
				title: 'showcase.openTable',
				line: 'showcase.openTableLine',
				target: { page: '/room' },
				spot: '[data-testid="room-open-table"]'
			},
			{
				// Dice as solids, in six looks, on the same table (plan M249).
				id: 'dice',
				icon: 'roll',
				title: 'showcase.dice',
				line: 'showcase.diceLine',
				target: { page: '/room' },
				spot: '[data-testid="room-open-table"]'
			},
			{
				// On the open table; its Cards tab lists an imported game's (plan M250).
				id: 'card-reader',
				icon: 'deck',
				title: 'showcase.cardReader',
				line: 'showcase.cardReaderLine',
				target: { page: '/room' },
				spot: '[data-testid="room-open-table"]'
			},
			{
				// A game's PDF, beside the same table (plan M262).
				id: 'rulebooks',
				icon: 'glossary',
				title: 'showcase.rulebooks',
				line: 'showcase.rulebooksLine',
				target: { page: '/room' },
				spot: '[data-testid="room-open-table"]'
			},
			{
				// The vote opens a room, which the demo never does.
				id: 'room-vote',
				icon: 'vote',
				title: 'showcase.roomVote',
				line: 'showcase.roomVoteLine',
				target: { page: '/new-game' },
				spot: '[data-testid="new-game-vote"]'
			},
			{
				// Played by text over weeks (plan M198).
				id: 'slow-games',
				icon: 'timer',
				title: 'showcase.slowGames',
				line: 'showcase.slowGamesLine',
				target: { page: '/new-game' },
				spot: '[data-testid="new-game-pace"]'
			},
			{
				// The room's server keeps them for 30 days, with nothing to press (plan M259).
				id: 'unfinished-games',
				icon: 'undo',
				title: 'showcase.unfinishedGames',
				line: 'showcase.unfinishedGamesLine',
				target: { page: '/join-game' }
			},
			{
				// On the open table, on the device that runs the room (plan M259).
				id: 'give-hand',
				icon: 'takeInHand',
				title: 'showcase.giveHand',
				line: 'showcase.giveHandLine',
				target: { page: '/room' },
				spot: '[data-testid="room-open-table"]'
			},
			{
				// The players choose who goes on with it (plan M232).
				id: 'storyteller-away',
				icon: 'transfer',
				title: 'showcase.storytellerAway',
				line: 'showcase.storytellerAwayLine',
				target: { demo: 'day', view: 'session' }
			},
			{
				// Listed first in Players once a room is open, which the demo never does (plan M237).
				id: 'second-storyteller',
				icon: 'players',
				title: 'showcase.secondStoryteller',
				line: 'showcase.secondStorytellerLine',
				target: { demo: 'day', view: 'players' }
			},
			{
				// A demo game of its own, as the tab is only in a game with several towns (plan M246).
				id: 'town-storytellers',
				icon: 'home',
				title: 'showcase.townStorytellers',
				line: 'showcase.townStorytellersLine',
				target: { demo: 'towns', view: 'towns' }
			},
			{
				id: 'move-players',
				icon: 'swap',
				title: 'showcase.movePlayers',
				line: 'showcase.movePlayersLine',
				target: { demo: 'towns', view: 'towns' },
				spot: '[data-testid="towns-panel"] > button'
			},
			{
				// The Storyteller lets newcomers in, and may talk with them first (2026-12-23).
				id: 'waiting-room',
				icon: 'join',
				title: 'showcase.waitingRoom',
				line: 'showcase.waitingRoomLine',
				target: { page: '/room' },
				spot: '[data-testid="room-waiting-setting"]'
			},
			{
				id: 'call',
				icon: 'callOpen',
				title: 'showcase.call',
				line: 'showcase.callLine',
				target: { demo: 'day', view: 'call' }
			},
			{
				// Call > Only for you, with Under the board (Trevor, 2026-12-31).
				id: 'call-where',
				icon: 'callOpen',
				title: 'showcase.callWhere',
				line: 'showcase.callWhereLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-faces-where"]'
			},
			{
				// Call > Only for you > Voice and video (Trevor, 2026-12-26).
				id: 'call-blur',
				icon: 'callOpen',
				title: 'showcase.callBlur',
				line: 'showcase.callBlurLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
			},
			{
				// Call > Only for you > Voice and video (M234).
				id: 'call-centre',
				icon: 'callOpen',
				title: 'showcase.callCentre',
				line: 'showcase.callCentreLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
			},
			{
				id: 'call-float',
				icon: 'openInNewTab',
				title: 'showcase.callFloat',
				line: 'showcase.callFloatLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-float-open"]'
			},
			{
				id: 'chat',
				icon: 'messages',
				title: 'showcase.chat',
				line: 'showcase.chatLine',
				target: { demo: 'day', view: 'chat' }
			},
			{
				// Over the field of the Storyteller's private chats (plan M233): a player's chat in
				// the list, which opens on them.
				id: 'saved-replies',
				icon: 'reply',
				title: 'showcase.savedReplies',
				line: 'showcase.savedRepliesLine',
				target: { demo: 'day', view: 'chat' },
				spot: '[data-testid="chat-list-item"][data-chat^="sample-"]'
			},
			{
				// Named rooms by day (plan M231).
				id: 'places',
				icon: 'places',
				title: 'showcase.places',
				line: 'showcase.placesLine',
				target: { demo: 'day', view: 'places' }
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
				// Room Settings > Streaming, then Stream this game (plan M175), in a room's own call.
				id: 'stream',
				icon: 'stream',
				title: 'showcase.stream',
				line: 'showcase.streamLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="call-setup-open"]'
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
				id: 'transcript',
				icon: 'transcript',
				title: 'showcase.transcript',
				line: 'showcase.transcriptLine',
				target: { demo: 'day', view: 'transcript' }
			},
			{
				// Pro (Trevor, 2026-12-22): each person says yes for themselves before anything
				// of them is recorded; kept 30 days.
				id: 'recording',
				icon: 'recording',
				title: 'showcase.recording',
				line: 'showcase.recordingLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="record-own"]'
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
				id: 'microphone-sensitivity',
				icon: 'mic',
				title: 'showcase.sensitivity',
				line: 'showcase.sensitivityLine',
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
				id: 'slow-connection',
				icon: 'callOpen',
				title: 'showcase.slowConnection',
				line: 'showcase.slowConnectionLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="seat"]:has([data-testid="signal-bars"])'
			},
			{
				id: 'connection',
				icon: 'info',
				title: 'showcase.connection',
				line: 'showcase.connectionLine',
				target: { demo: 'day', view: 'board' },
				spot: '[data-testid="mode-menu"]'
			},
			{
				id: 'video-quality',
				icon: 'camera',
				title: 'showcase.quality',
				line: 'showcase.qualityLine',
				target: { demo: 'day', view: 'call' },
				spot: '[data-testid="video-quality"]'
			},
			{
				id: 'discord-call',
				icon: 'callOpen',
				title: 'showcase.discordCall',
				line: 'showcase.discordCallLine',
				target: { page: '/room' },
				spot: '[data-testid="room-call-change"]'
			},
			{
				id: 'own-computer-call',
				icon: 'download',
				title: 'showcase.ownCall',
				line: 'showcase.ownCallLine',
				target: { page: '/room' },
				spot: '[data-testid="room-call-change"]'
			}
		]
	}
];
