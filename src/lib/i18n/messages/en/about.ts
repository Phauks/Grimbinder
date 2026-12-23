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
		'Hosts get the notes, timers and night order they need. The app can run some games itself, so everyone plays.',
	'about.does.make': 'Make your own',
	'about.does.make.text':
		'Build scripts, characters and whole games, then share them in the Workshop.',
	'about.does.free': 'No account needed',
	'about.does.free.text':
		'Open the site and play for free. An account adds friends, groups and public games.',
	'about.does.offline': 'Works without internet',
	'about.does.offline.text': 'Once opened, games on one device keep going with no connection.',
	'about.version': 'This version',
	'about.updated': 'Updated {date}',
	'about.number': 'Version {version}',
	'about.whatsNew': "What's new",
	'about.contact': 'Get in touch',
	'about.contact.text': "Something wrong, or an idea? You don't need an account to tell us.",
	'about.more': 'Good to know',
	'about.details': 'Details for a problem report'
} as const;
