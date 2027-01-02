/**
 * The FAQ page (features/about/FaqPage.svelte). Each answer says what the app does today:
 * change it in the same PR as the feature it describes. The words in braces are buttons' own
 * labels, filled in by features/about/faq.ts.
 */
export const faq = {
	'faq.start': 'Getting started',
	'faq.account': 'Do I need an account?',
	'faq.account.answer':
		'No. You need one for public games, friends, groups and publishing. It also syncs your games and scripts across devices.',
	'faq.phones': 'Does every player need a device?',
	'faq.phones.answer':
		'Usually not. Most games work in person with one device, and players can use their own if they like.',
	'faq.host': 'Does someone have to run the game?',
	'faq.host.answer': 'It depends on the game. The app can run those marked “{mark}”.',
	'faq.online': 'Can we play online?',
	'faq.online.answer':
		'Yes. Press {createRoom} and share its code, then talk by voice, video and chat. The room can open your Discord call instead.',
	'faq.ownCall': 'Can I run the call from my own computer?',
	'faq.ownCall.answer':
		'Yes. Get {app} from {downloads}, then turn on {offer} under {servers}. It needs a fast upload, and everyone can see your internet address.',
	'faq.sharpVideo': 'What do I need for 1080p video?',
	'faq.sharpVideo.answer':
		'A 1080p camera, a recent computer and a call that runs on someone’s computer. {quality} in the Call view tests your device.',
	'faq.speed': 'How fast does my internet need to be?',
	// Trevor (2026-12-31): "make a note that not all videos may stream at that resolution".
	'faq.speed.answer':
		'To save bandwidth, only the face you show big is sent at these sizes. Above 480p, the call has to run on someone’s computer.',
	'faq.speed.unit': 'Speeds in Mbps',
	'faq.speed.two': 'Call with one other person',
	'faq.speed.game': 'Game with 15 players and a {Host}',
	'faq.speed.run': 'Running that game’s call on your computer',
	'faq.otherSites': 'Can another site or app show your public games?',
	'faq.otherSites.answer':
		"Yes. {address} lists what anyone can see on {join}'s {public} tab, without players' names. It's a list of schema.org Events, updated every minute.",
	'faq.stream': 'Can I stream a game on Twitch or YouTube?',
	'faq.stream.answer':
		'Yes, if you’re 18 or over. In Call, turn on {streaming} under {settings}, then choose {stream}. Viewers only see and hear people who say yes.',
	'faq.during': 'During a game',
	'faq.closed': 'I closed the app or lost connection. Is my game gone?',
	'faq.closed.answer':
		'No. Open the app on the same device and your last game is on Home. Rooms stay open for 24 hours, and the code lets players back in.',
	'faq.takeOver': 'Can someone else take over as {Host}?',
	'faq.takeOver.answer':
		'Yes. Open {players}, choose someone, then {handOver}. They get the whole game once they accept.',
	'faq.offline': 'Does it work without internet?',
	'faq.offline.answer':
		"Yes, on one device, once you've opened the app online. Rooms and calls need the internet.",
	'faq.device': 'Your device and games',
	'faq.install': 'How do I install the app?',
	'faq.install.answer':
		"Choose {install} in the menu for the steps. If it isn't there, the app is already installed or your browser can't install it.",
	'faq.kept': 'Where are my games kept?',
	'faq.kept.answer':
		"On this device, and in your account if you sign in. Clearing your browser's data deletes what's only on the device. After some updates, older games won't open.",
	// Trevor's words (2026-12-31). Our own games stay out of it: they're a proof of concept, and
	// their Workshop pages say where AI helped.
	'faq.made': "How it's made",
	'faq.ai': 'How do you use AI to make the app?',
	'faq.ai.answer':
		"AI coding tools help build the app's internal systems and structures. They don't replace human creativity, or the people who design games.",
	'faq.aiHelper': 'What does the AI in the app do?',
	'faq.aiHelper.answer':
		'It helps people create games, characters and other coding elements, without removing or reducing human ingenuity and creativity.',
	'faq.else': 'Something else?',
	'faq.else.answer': "Tell us. You don't need an account, but leave a contact if you want a reply."
} as const;
