import { BRAND } from '#lib/core/brand.ts';

/**
 * The About page (features/about/AboutPage.svelte). What it says the app does is true today:
 * change it in the same PR as the feature it describes, as on the FAQ.
 */
export const about = {
	'about.intro': BRAND.tagline,
	'about.features': 'See the features',
	'about.questions': 'Common questions',
	'about.does': 'What it does',
	'about.does.where': 'Around a table or online',
	'about.does.where.text':
		'One device can run a whole game in person. Online, a room gives you voice, video and chat.',
	'about.does.host': 'Host, or let the app host',
	'about.does.host.text':
		'Hosts get the notes, timers and night order they need. The app can also run some games itself, so everyone gets to play.',
	'about.does.make': 'Make your own',
	'about.does.make.text':
		'Build scripts, characters and whole games, then share them in the Workshop.',
	'about.does.free': 'No account needed',
	'about.does.free.text':
		'Open the site and play for free. An account adds friends, groups and public games.',
	'about.does.offline': 'Works without internet',
	'about.does.offline.text':
		'Once the app is open, games on one device keep going without a connection.',
	'about.version': 'This version',
	'about.installUpdates': 'Install updates',
	'about.installBefore': 'Before opening',
	'about.installAfter': 'After opening',
	'about.updated': 'Updated {date}',
	'about.number': 'Version {version}',
	'about.whatsNew': "What's new",
	'about.contact': 'Get in touch',
	'about.contact.text': "Found a problem, or have an idea? You don't need an account to tell us.",
	'about.more': 'Good to know'
} as const;
