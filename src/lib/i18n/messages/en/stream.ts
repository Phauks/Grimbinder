/**
 * Streaming a game (plan M175): the room's switch, the streamer's agreement and link, and each
 * person's own yes. The words of the agreement and the question are the privacy review's
 * (2026-12-24); a change to what they say needs a new STREAM_WORDING (core/stream).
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
		'You get a link to a page made for streaming. It shows what everyone at the table can see, and never characters, notes, chats or the join code.',
	'stream.agree.each':
		'Each person decides for themselves. Anyone who says no shows as a seat number, with no voice or face.',
	'stream.agree.only':
		'Stream that page only, never the app’s own screen: it shows and plays people who said no.',
	'stream.agree.name':
		'People about to join will see that you’re streaming the game, with the name you use in it.',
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
	'stream.obs':
		'In OBS, add a Browser source with this link, 1920 wide and 1080 high, and turn on Control audio via OBS.',
	'stream.desktop':
		'Mute Desktop Audio in OBS too: the app’s own sound includes people who said no.',
	'stream.lost': 'Another of your devices made this link. Make a new one to stream from here.',
	'stream.layout': 'Everyone shows',
	'stream.layout.table': 'Around the table',
	'stream.layout.rows': 'Faces in rows',
	'stream.delay': 'Set a stream delay too, so players can’t watch for clues.',
	'stream.end': 'End stream',
	'stream.report': 'Report this stream',
	'stream.ask.title': '{name} is streaming this game',
	'stream.ask.titleNobody': 'This game is being streamed',
	'stream.ask.body':
		'Anyone can watch, and it may stay online. With both off, the stream shows only your place at the table, with no name or picture.',
	'stream.ask.off':
		'For people 18 or over. Your name and picture show if you turn on either one. You can turn them off at any time in Call, but what has already been streamed can’t be taken back.',
	'stream.ask.others': 'Others may still say your name, and their microphones may pick you up.',
	'stream.page.player': 'Player {number}',
	'stream.page.players': '{count} players',
	'stream.page.alive': '{alive} alive',
	'stream.page.aliveGhost': '{alive} alive, 1 ghost vote',
	'stream.page.aliveGhosts': '{alive} alive, {ghosts} ghost votes',
	'stream.page.asleep': 'The town is asleep',
	'stream.page.nominates': '{name} nominates',
	'stream.page.votes': '{count} votes',
	'stream.page.votesOf': '{count} of {needed} votes',
	'stream.page.talking': 'Talking now',
	'stream.page.sound': 'Turn on sound',
	'stream.page.over': 'This stream is over',
	'stream.page.overHint': 'Its link no longer works. Whoever streams the game can make a new one.',
	'stream.page.home': 'Home'
} as const;
