/**
 * The FAQ page (features/about/FaqPage.svelte). Each answer says what the app does today:
 * change it in the same PR as the feature it describes. The words in braces are buttons' own
 * labels, filled in by features/about/faq.ts.
 */
export const faq = {
	'faq.start': 'Getting started',
	'faq.account': 'Do I need an account?',
	'faq.account.answer':
		'No. You can run a game, or join one with its code, without signing in. An account is for public games, friends, groups and publishing. It also keeps your games and scripts the same on all your devices.',
	'faq.phones': 'Does every player need a device?',
	'faq.phones.answer':
		'Usually not. Most games can be played in person from one device. Players who want to join on their own device open this site and type the room code, with nothing to install. A game that keeps its players in two rooms does need a device each.',
	'faq.host': 'Does someone have to run the game?',
	'faq.host.answer':
		'It depends on the game. In {newGame}, the app can run the ones marked "{mark}".',
	'faq.online': 'Can we play online?',
	'faq.online.answer':
		"Yes. {newGame} opens a room. Share its code, and everyone can talk by voice, video and chat in the app, so you don't need another call app. If your group already talks on Discord, the room can open that call instead.",
	'faq.during': 'During a game',
	'faq.closed': 'I closed the app or lost connection. Is my game gone?',
	'faq.closed.answer':
		'No. Open the app again on the same device: your last game is at the top of Home. Players keep their seat, and the room code lets them back in too. A room stays open for 24 hours after it was last used.',
	'faq.takeOver': 'Can someone else take over as {Host}?',
	'faq.takeOver.answer':
		'Yes. Open {players}, choose someone in the room, then {make}. They get the game with every character and note once they accept, and you stay in the room as a player.',
	'faq.offline': 'Does it work without internet?',
	'faq.offline.answer':
		"Yes, on one device, once you have opened the app with a connection. Rooms, players' devices and calls need internet.",
	'faq.device': 'Your device and games',
	'faq.install': 'How do I install the app?',
	'faq.install.answer':
		"Choose {install} in the menu, and it shows the steps for your browser. If the button isn't there, the app is already installed or your browser can't install it.",
	'faq.kept': 'Where are my games kept?',
	'faq.kept.answer':
		"On this device, and in your account too if you sign in. Clearing your browser's data deletes what is only on the device. Now and then an update changes how games are saved, and a game from before it won't open.",
	'faq.else': 'Something else?',
	'faq.else.answer':
		"Tell us what's wrong, or what you'd like to see. You don't need an account. Leave a way to reach you if you want an answer."
} as const;
