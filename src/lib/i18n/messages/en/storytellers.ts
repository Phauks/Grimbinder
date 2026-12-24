/**
 * Two Storytellers (a `twoStorytellers` rule character: the Knaves): which one each player goes
 * to, their names, who lies, and the switch (src/lib/features/grimoire, src/lib/features/savant).
 */
export const storytellers = {
	'storytellers.title': 'Storytellers',
	'storytellers.wentTo': 'Went to',
	'storytellers.wentToLabel': 'Which {Host} {seat} went to',
	'storytellers.default': '{Host} {number}',
	'storytellers.lies': 'lies',
	'storytellers.name': '{Host} {number}, name',
	'storytellers.liar': 'Who lies',
	'storytellers.undecided': 'Not decided',
	'storytellers.switch': 'Switch',
	'storytellers.switched': 'They’ve switched. They can usually only switch once per game.',
	'storytellers.notSwitched': 'They can switch once per game, at dusk.',
	'storytellers.liarFalse': 'The lying {Host}: the information must be false.',
	'storytellers.truthTrue': 'The truthful {Host}: normal information.',
	'storytellers.savantLies': '{character}: the lying {Host}, so both are false.',
	'storytellers.savantTruth': '{character}: the truthful {Host}, so both may be true.'
} as const;
