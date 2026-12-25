/**
 * The FAQ page (features/about/FaqPage.svelte). Each answer says what the app does today:
 * change it in the same PR as the feature it describes. The words in braces are buttons' own
 * labels, filled in by features/about/faq.ts.
 */
export const faq = {
	'faq.start': 'Getting started',
	'faq.account': 'Do I need an account?',
	'faq.account.answer':
		'No. You can run a game, or join one with its code, without signing in. You need an account for public games, friends, groups and publishing. It also keeps your games and scripts in sync on all your devices.',
	'faq.phones': 'Does every player need a device?',
	'faq.phones.answer':
		"Usually not. Most games can be played in person with one device. Players who want to use their own can open this site and type the room code. There's nothing to install. A game that keeps its players in two rooms does need a device for each player.",
	'faq.host': 'Does someone have to run the game?',
	'faq.host.answer':
		'It depends on the game. When you choose a game, those marked “{mark}” can be run by the app.',
	'faq.online': 'Can we play online?',
	'faq.online.answer':
		"Yes. Press {createRoom} and share its code, and everyone can talk by voice, video and chat in the app, so you don't need another call app. If your group already talks on Discord, the room can open that call instead. It stays on Discord and doesn't come into the app.",
		"Yes. {newGame} opens a room. Share its code, and everyone can talk by voice, video and chat in the app, so you don't need another call app. If your group already talks on Discord, the room can open that call instead. It stays on Discord and doesn't come into the app.",
	'faq.ownCall': 'Can I run the call from my own computer?',
	'faq.ownCall.answer':
		"Yes, on Windows, Mac or Linux. In your room, open {change}, choose {mine} and download the program. Everyone gets HD for free and players install nothing, but it needs a fast upload and your computer has to stay awake. You and your players can see each other's internet addresses unless they hide theirs, so it's best with people you know.",
	'faq.otherSites': 'Can another site or app show your public games?',
	'faq.otherSites.answer':
		"Yes. {address} lists every public game with what anyone can see on {join}'s {public} tab, but not players' names. It's a list of schema.org Events, so calendars, bots and other apps can read it, and it updates once a minute.",
	'faq.stream': 'Can I stream a game on Twitch or YouTube?',
	'faq.stream.answer':
		'Yes, if you are 18 or over. Open Call. Whoever runs the room turns on {streaming} under {settings}. Then choose {stream}, and add the link you get to your streaming program, such as OBS. Viewers see and hear only the people who say yes.',
	'faq.during': 'During a game',
	'faq.closed': 'I closed the app or lost connection. Is my game gone?',
	'faq.closed.answer':
		'No. Open the app again on the same device and your last game is at the top of Home. Players keep their seats, and the room code lets them back in. A room stays open for 24 hours after it was last used.',
	'faq.takeOver': 'Can someone else take over as {Host}?',
	'faq.takeOver.answer':
		'Yes. Open {players}, choose someone in the room, then {make}. They get the game with every character and note once they accept, and you stay in the room as a player.',
	'faq.offline': 'Does it work without internet?',
	'faq.offline.answer':
		"Yes, on one device, as long as you've opened the app online before. Rooms, players' devices and calls need the internet.",
	'faq.device': 'Your device and games',
	'faq.install': 'How do I install the app?',
	'faq.install.answer':
		"Choose {install} in the menu to see the steps for your browser. If the button isn't there, the app is already installed or your browser can't install it.",
	'faq.kept': 'Where are my games kept?',
	'faq.kept.answer':
		"On this device, and in your account too if you sign in. Clearing your browser's data deletes anything that's only on the device. Now and then, an update changes how games are saved, and older games won't open after that.",
	'faq.else': 'Something else?',
	'faq.else.answer':
		"Tell us what's wrong, or what you'd like to see. You don't need an account. If you want a reply, tell us how to reach you."
} as const;
