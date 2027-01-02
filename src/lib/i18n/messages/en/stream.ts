/**
 * Streaming a game (plan M175): the room's switch, the streamer's agreement and link, and each
 * person's own yes. The words of the agreement and the question are the privacy review's
 * (2026-12-24, and Twitch's lines from privacy-check/twitch-wording.md, 2027-01-01); a change to what they say needs a new STREAM_WORDING (core/stream).
 */
export const stream = {
	'stream.switch': 'Streaming',
	'stream.mark': 'Live stream',
	'stream.byNobody': 'Streamed live',
	'stream.by': 'Streamed live by {name}',
	'stream.this': 'Stream this game',
	'stream.voice': 'Stream my voice',
	'stream.camera': 'Stream my camera',
	'stream.agree.what':
		'You get a link to a page made for streaming. It shows what everyone at the table can see, and never hidden cards, characters, notes, chats or the join code.',
	'stream.agree.each':
		'Each person says yes for themselves. Anyone who doesn’t is a seat number, with no voice or face.',
	'stream.agree.twitch':
		'On Twitch, chat’s guesses, predictions, markers and the panel name only people who said yes.',
	'stream.agree.only':
		'Stream that page only, never the app’s own screen: it shows and plays people who said no.',
	'stream.agree.name':
		'People about to join see that you stream the game, with your name in the game.',
	'stream.agree.yours':
		'What you send out can’t be taken back. You’re responsible for your stream.',
	'stream.agree.age': 'You need to be 18 or over.',
	'stream.agree.yes': 'I agree, make the link',
	'stream.yours': 'Your stream',
	'stream.link': 'Stream link',
	'stream.copy': 'Copy stream link',
	'stream.copyFailed': 'Couldn’t copy the link',
	'stream.show': 'Show link',
	'stream.hide': 'Hide link',
	'stream.newLink': 'New link, and stop this one',
	'stream.desktop':
		'In OBS, mute Desktop Audio and Mic/Aux. Otherwise viewers hear everything you do.',
	'stream.lost':
		'This link was made on another of your devices. Make a new one to stream from here.',
	'stream.layout': 'Everyone shows',
	/** Which of a game's towns it shows, in a game with several. */
	'stream.town': 'Town',
	'stream.town.mine': 'The town I’m in',
	'stream.layout.table': 'Around the table',
	'stream.layout.rows': 'Faces in rows',
	'stream.end': 'End stream',
	'stream.report': 'Report this stream',
	'stream.ask.title': '{name} is streaming this game',
	'stream.ask.titleNobody': 'This game is being streamed',
	'stream.ask.body':
		'Anyone can watch, and it may stay online. With both off, the stream shows only your place at the table and how many cards you hold, with no name or picture. Whatever is face up on the table shows, with any words on it.',
	'stream.ask.twitch':
		'On Twitch, viewers can guess who’s evil or who’ll win, and bet channel points on it. Your name can show in the chat, in predictions, in the video’s markers and in a panel. With both off, you’re a number there too.',
	'stream.ask.off':
		'For people 18 or over. Your name and picture show with either one. Turn them off at any time in Call; what already went out can’t be taken back.',
	'stream.ask.others': 'Others may still say your name, and their microphones may pick you up.',
	'stream.page.player': 'Player {number}',
	'stream.page.players': '{count} players',
	'stream.page.cards': { one: '{count} card', other: '{count} cards' },
	'stream.page.alive': '{alive} alive',
	'stream.page.aliveGhost': '{alive} alive, 1 ghost vote',
	'stream.page.aliveGhosts': '{alive} alive, {ghosts} ghost votes',
	'stream.page.asleep': 'The town is asleep',
	'stream.page.nominates': '{name} nominates',
	'stream.page.votes': '{count} votes',
	'stream.page.votesOf': {
		one: '{count} vote, {needed} needed',
		other: '{count} votes, {needed} needed'
	},
	'stream.page.talking': 'Talking now',
	'stream.page.sound': 'Turn on sound',
	'stream.page.over': 'This stream is over',
	'stream.page.overHint': 'This link no longer works. The streamer can make a new one.',
	'stream.page.home': 'Home',
	// Setting up OBS: the words in braces are what OBS itself shows (streaming/obs-steps.ts).
	'obs.title': 'Set up OBS',
	'obs.before':
		'You can do this before your game. The link comes later, from Call and Stream this game.',
	'obs.get': 'Get OBS',
	'obs.get.how':
		'OBS is free. Install it on the computer you’ll stream from, and open the game there too.',
	'obs.add': 'Add a browser source',
	'obs.add.how': 'Under {sources}, press {plus}. Choose {browser}, then {addNew}.',
	'obs.fill': 'Fill it in',
	'obs.fill.how':
		'Paste your stream link into {url}. Set {width} to 1920 and {height} to 1080, then turn on {audio}.',
	'obs.mute': 'Mute the other sound',
	'obs.mute.how':
		'In the {mixer}, mute {desktop} and {mic}, so viewers only hear people who said yes. Turn on {voice} in the app to be heard.',
	'obs.delay': 'Add a delay',
	'obs.delay.how': 'In {advanced}, turn on {delay}, so players can’t watch your stream for clues.',
	'obs.start': 'Go live',
	'obs.start.how':
		'Check that you see the table and that the {browser} meter moves. Then press {start}.',
	'obs.next': 'Next game?',
	'obs.next.how':
		'Each game has its own link. Double-click {browser} under {sources} and paste the new one into {url}.',
	'obs.size': 'Picture too small or too big?',
	'obs.size.how': 'Choose {fit}.',
	'obs.black': 'Sound but no picture?',
	'obs.black.how': 'In {advanced}, turn off {acceleration}.',
	'obs.checked':
		'Last checked on {date}, in OBS {version} on {system}. Not yet tried on Windows or Mac.',
	'obs.website': 'OBS website'
} as const;
