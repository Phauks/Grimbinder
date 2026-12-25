/**
 * How many of each character type a game deals, on the Game designer
 * (src/lib/features/game-designer/dealing): each type's rule, the table they work out to, and the
 * teams on How it plays.
 */
export const dealDesigner = {
	'deal-designer.each': 'How many of each',
	'deal-designer.table': 'What that deals out',
	'deal-designer.full': 'Every player gets a character',
	'deal-designer.wrong': 'With {players} players, that deals {dealt}',
	'deal-designer.edit': 'How many {types}: {rule}',
	'deal-designer.howMany': 'How many {types}',

	'deal-designer.way.rest': 'Everyone else',
	'deal-designer.way.restAbout': 'Fills whatever seats are left',
	'deal-designer.way.same': 'Always the same',
	'deal-designer.way.sameAbout': 'One number for every player count',
	'deal-designer.way.steps': 'Goes up',
	'deal-designer.way.stepsAbout': '1 more at a player count, then every few after',
	'deal-designer.way.share': 'A share',
	'deal-designer.way.shareAbout': '1 for every few players',
	'deal-designer.way.range': '{host} picks',
	'deal-designer.way.rangeAbout': 'Any number between a lowest and a highest',
	'deal-designer.way.each': 'Set each one',
	'deal-designer.way.eachAbout': 'A number for each player count',

	'deal-designer.done': 'Done',
	'deal-designer.count': 'How many',
	'deal-designer.start': 'Starts at',
	'deal-designer.from': '1 more at',
	'deal-designer.every': 'Then 1 more every',
	'deal-designer.never': 'Never',
	'deal-designer.most': 'At most',
	'deal-designer.anyNumber': 'Any number',
	'deal-designer.per': '1 for every',
	'deal-designer.lowest': 'Lowest',
	'deal-designer.highest': 'Highest',

	'deal-designer.rule.same': 'Always {count}',
	'deal-designer.rule.once': '{start}, then {next} from {from} players',
	'deal-designer.rule.steps': {
		one: '{start}, then 1 more at {from} players and every player after',
		other: '{start}, then 1 more at {from} players and every {count} after'
	},
	'deal-designer.rule.stepsMost': {
		one: '{start}, then 1 more at {from} players and every player after, {most} at most',
		other: '{start}, then 1 more at {from} players and every {count} after, {most} at most'
	},
	'deal-designer.rule.share': {
		one: '1 for every player',
		other: '1 for every {count} players'
	},
	'deal-designer.rule.pickAny': '{host} picks',
	'deal-designer.rule.pickOr': '{host} picks, {min} or {max}',
	'deal-designer.rule.pickTo': '{host} picks, {min} to {max}',
	'deal-designer.rule.each': 'Set for each player count',

	'deal-designer.total': '{count} of {players}',
	'deal-designer.or': '{least} or {most}',
	'deal-designer.to': '{least} to {most}',
	'deal-designer.changes': {
		one: '{count} character changes these',
		other: '{count} characters change these'
	},
	'deal-designer.noChanges': 'No character changes these',
	'deal-designer.changers': 'Characters that change the counts'
} as const;
