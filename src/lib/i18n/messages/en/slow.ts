/** Slow games, played by text over days (plan M198): what the notifications say. */
export const slow = {
	'slow.notify': 'Notify me about this game',
	/** A switch among the timer's controls; it only goes off. */
	'slow.standIn': 'Someone can run it if you’re away',
	'slow.standInOff': 'Turn this off?',
	'slow.standInOff.what':
		'If you’re away, nobody can take over, and the room deletes its copy of your grimoire. You can’t turn this back on for this game.',
	'slow.push.day.title': 'A new day has begun',
	'slow.push.day.body': 'See what happened in the night, then nominate and vote.',
	'slow.push.nominated.title': 'You’ve been nominated',
	'slow.push.nominated.body': 'Make your case before the day ends.',
	'slow.push.given.title': 'There’s something for you',
	'slow.push.given.body': 'Open your slow game to see it. Only you can.',
	'slow.push.last-hours.title': 'The day ends soon',
	'slow.push.last-hours.body': 'Votes are open, and you haven’t voted yet.',
	'slow.push.wrote.title': 'You have a new private message',
	'slow.push.wrote.by': '{name} wrote to you',
	'slow.push.wrote.body': 'Open your slow game to read it.',
	'slow.push.run-it.title': 'You’re chosen to run the game',
	'slow.push.run-it.body': 'The players agreed. Open the game to take over.',
	'slow.push.day-over.title': 'The day’s time is up',
	'slow.push.day-over.body': 'The votes are closed. Open the game to go on.',
	'slow.push.night-over.title': 'The night’s time is up',
	'slow.push.night-over.body': 'Open the game to start the day.',
	'slow.push.answers-in.title': 'Every answer is in',
	'slow.push.answers-in.body': 'You can go on with the night.',
	'slow.push.stand-in.title': 'Someone offers to run your game',
	'slow.push.stand-in.body': 'You’ve been away for days. Open the game to keep running it.'
} as const;
