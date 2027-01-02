import type { ShowcaseGroup } from './showcase-items.ts';

/** The Features page's rows about people, accounts and the app itself. */
export const PEOPLE_FEATURES: ShowcaseGroup = {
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
			// The Room's own switch (Trevor, 2027-01-02).
			id: 'public-room',
			icon: 'room',
			title: 'showcase.publicRoom',
			line: 'showcase.publicRoomLine',
			target: { page: '/room' }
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
			id: 'notifications',
			icon: 'alerts',
			title: 'showcase.notifications',
			line: 'showcase.notificationsLine',
			target: { page: '/settings/notifications' },
			spot: '[data-testid="notifications"]'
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
			// Conventions and other events people run (plan M229; Trevor, 2026-12-31).
			id: 'events',
			icon: 'events',
			title: 'showcase.events',
			line: 'showcase.eventsLine',
			target: { page: '/events' }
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
			// Reply in thread on a message in a group's channel (plan M215).
			id: 'group-threads',
			icon: 'reply',
			title: 'showcase.groupThreads',
			line: 'showcase.groupThreadsLine',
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
			// Play a game in a voice channel's head, and Join the game while it is on (plan M215).
			id: 'channel-game',
			icon: 'resume',
			title: 'showcase.channelGame',
			line: 'showcase.channelGameLine',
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
			target: { page: '/join-game' },
			spot: '[data-testid="schedule-game"]'
		},
		{
			// The open games feed other sites read: the games on Join game's Public tab; the FAQ
			// gives its address (plan M199).
			id: 'open-games-feed',
			icon: 'share',
			title: 'showcase.openGamesFeed',
			line: 'showcase.openGamesFeedLine',
			target: { page: '/join-game' },
			spot: '[role="tab"][data-value="public"]'
		},
		{
			// On Join game's Public tab (plan M173).
			id: 'game-alerts',
			icon: 'alerts',
			title: 'showcase.gameAlerts',
			line: 'showcase.gameAlertsLine',
			target: { page: '/join-game' },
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
			target: { page: '/join-game' }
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
		},
		{
			// Roles to apply for and ways to help (M220; Trevor, 2026-12-28).
			id: 'contribute',
			icon: 'sponsor',
			title: 'showcase.contribute',
			line: 'showcase.contributeLine',
			target: { page: '/contribute' }
		}
	]
};
