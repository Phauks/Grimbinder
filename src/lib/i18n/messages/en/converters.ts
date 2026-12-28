/** Converters (Trevor, 2026-12-24): a script of one game made into the same script of another. */
export const converters = {
	/** The two games a converter goes between: "Clocktower to Last Orders". */
	'converters.games': '{from} to {to}',
	/** The same for one that works both ways. */
	'converters.gamesBoth': '{from} and {to}',
	'converters.pairs': 'Characters',
	'converters.how':
		'Open a script in your Library and choose Convert. You’ll get a copy for {game}.',
	'converters.howBoth':
		'Open a {from} or {game} script in your Library and choose Convert. You’ll get a copy for the other game.',
	'converters.action': 'Convert',
	'converters.play': 'Convert and play',
	'converters.adds': 'Adds the converter “{name}”.',
	'converters.title': 'Convert {name}',
	'converters.with': 'Converter',
	'converters.needsGame': 'Add {game} to your Library first.',
	'converters.changed': 'Changes',
	'converters.kept': 'Stays the same',
	'converters.keptWhy':
		'{game} has no match for these, so they come along as the script’s own characters.',
	'converters.leftOut': 'Left out',
	'converters.leftOutWhy': '{game} has nothing like these. You can add others.',
	/** Between a character and the one it becomes, for a screen reader. */
	'converters.becomes': 'becomes',
	'converters.bothWays': 'matches',
	'converters.problem.not-converter': 'This isn’t a converter.',
	'converters.problem.other-format': 'This converter was made for another version of the app.',
	'converters.problem.no-id': 'The converter needs an id.',
	'converters.problem.no-name': 'The converter needs a name.',
	'converters.problem.too-long': 'This is empty or too long: {where}',
	'converters.problem.bad-game': 'This doesn’t name a game: {where}',
	'converters.problem.bad-pairs': 'This isn’t a pair of characters: {where}'
} as const;
