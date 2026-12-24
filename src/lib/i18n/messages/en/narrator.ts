/**
 * The app's narrator (Host: The app, Trevor 2026-12-17): the screen on a device in the middle
 * of the table, reading each night step aloud while nobody hosts.
 */
export const narrator = {
	'narrator.title': 'Narrator',
	'narrator.step': 'Step {number} of {count}',
	'narrator.ready':
		'Put this device where everyone can hear it. When everyone knows their character, press Start.',
	'narrator.start': 'Start',
	'narrator.pause': 'Pause',
	'narrator.resume': 'Resume',
	'narrator.skip': 'Skip',
	'narrator.left': '{seconds} seconds left',
	'narrator.next': 'Next: {names}.',
	'narrator.whoDied': 'Choose anyone who died.',
	'narrator.nightOver': 'The night is over.',
	'narrator.startDay': 'Start the day',
	'narrator.dayLine': 'Talk it over, then vote.',
	'narrator.startNight': 'Start the night',
	'narrator.loading': 'Loading the night',
	// The Game designer's Narrator section: how a game's night is paced.
	'narrator.design.hear': 'Hear it',
	'narrator.design.night': 'Play the night',
	'narrator.design.stop': 'Stop',
	'narrator.design.lines': "The night's lines",
	'narrator.design.play': 'Play {step}',
	'narrator.design.stopStep': 'Stop {step}',
	'narrator.design.act': { one: '{count} second to act', other: '{count} seconds to act' },
	'narrator.design.seconds': { one: '{count} second', other: '{count} seconds' },
	'narrator.design.short': '{count} s',
	'narrator.design.pauseAfter': 'Pause after “{phrase}”',
	'narrator.design.pauseNow': 'Pause after “{phrase}”: {seconds}',
	'narrator.design.playLine': 'Play this line',
	'narrator.design.stopLine': 'Stop this line',
	'narrator.design.reset': 'Reset',
	'narrator.design.hosted':
		'No one hears these lines while a {Host} runs every game. To have the app read them, change Who runs it.',
	'narrator.design.noNight': 'This game has no night to read aloud.',
	'narrator.design.ownVoice': 'Couldn’t load the narrator’s voice',
	'narrator.design.ownVoiceLine': 'This device’s own voice will read instead, without your pauses.',
	'narrator.hostApp': 'The app (Beta)',
	'narrator.hostAppHint':
		'The app reads each night step aloud, so everyone plays. For games that need no {Host}.',
	'narrator.hostAppNeedsGame': '{game} needs a {Host}.'
} as const;
