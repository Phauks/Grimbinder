import { BRAND } from '#lib/core/brand.ts';

/**
 * The About page (features/about/AboutPage.svelte). What it says the app does is true today:
 * change it in the same PR as the feature it describes, as on the FAQ.
 */
export const about = {
	'about.intro': 'Play games with your friends, around a table or far apart.',
	'about.madeBy': `Made by ${BRAND.maker}`,
	'about.features': 'See the features',
	'about.questions': 'Common questions',
	'about.does': 'What it does',
	'about.does.kinds': 'Many kinds of games',
	'about.does.kinds.text':
		'Play hidden role, word, drawing and guessing games. Find more in the Workshop.',
	'about.does.where': 'Around a table or online',
	'about.does.where.text': 'Play in person on one device, or online with voice, video and chat.',
	'about.does.host': 'Host, or let the app host',
	'about.does.host.text':
		'Hosts get notes, timers and each step in order. The app can also run some games itself.',
	'about.does.table': 'An open table',
	'about.does.table.text':
		'Online, play any game by hand with cards, dice and boards everyone can move.',
	'about.does.make': 'Make your own',
	'about.does.make.text':
		'Build a whole game, or new characters for one, then share it in the Workshop.',
	'about.does.free': 'No account needed',
	'about.does.free.text':
		'Open the site and play. An account adds friends, groups and public games.',
	'about.does.offline': 'Works without internet',
	'about.does.offline.text': 'Games on one device keep going without a connection.',
	'about.version': 'This version',
	'about.installUpdates': 'Install updates',
	'about.installBefore': 'Before opening',
	'about.installAfter': 'After opening',
	'about.updated': 'Updated {date}',
	'about.number': 'Version {version}',
	'about.contact': 'Get in touch',
	'about.contact.text': "Found a problem, or have an idea? You don't need an account to tell us.",
	'about.more': 'Good to know',
	'about.source': 'Source code'
} as const;
