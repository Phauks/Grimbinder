/**
 * The app's narrator (Host: The app, Trevor 2026-12-17): the screen on a device in the middle
 * of the table, reading each night step aloud while nobody hosts.
 */
export const narrator = {
	'narrator.title': 'Narrator',
	'narrator.step': 'Step {number} of {count}',
	'narrator.ready':
		'Put this device where everyone can hear it. When everyone knows their character, tap Start.',
	'narrator.start': 'Start',
	'narrator.pause': 'Pause',
	'narrator.resume': 'Resume',
	'narrator.skip': 'Skip',
	'narrator.left': '{seconds} seconds left',
	'narrator.next': 'Next: {names}.',
	'narrator.whoDied': 'Tap anyone who died.',
	'narrator.nightOver': 'The night is over.',
	'narrator.startDay': 'Start the day',
	'narrator.dayLine': 'Talk it over, then vote.',
	'narrator.startNight': 'Start the night',
	'narrator.loading': 'Loading the night',
	'narrator.hostApp': 'The app (Beta)',
	'narrator.hostAppHint':
		'The app reads each night step aloud, so everyone plays. For games that need no {Host}.',
	'narrator.hostAppNeedsGame': '{game} needs a {Host}. Choose a Werewolf script.'
} as const;
