/** Voting on a nomination from players' phones (src/lib/features/nomination-vote). */
export const nominationVote = {
	'nomination-vote.title': 'Vote',
	'nomination-vote.nominate': 'Nominate',
	'nomination-vote.raise': 'Raise hand',
	'nomination-vote.lower': 'Lower hand',
	'nomination-vote.count': '{votes} votes, {needed} needed',
	'nomination-vote.countOnly': '{votes} votes',
	'nomination-vote.hidden': 'Hidden',
	'nomination-vote.start': 'Start the count',
	'nomination-vote.pause': 'Pause the count',
	'nomination-vote.reveal': 'Reveal',
	'nomination-vote.save': 'Save the votes',
	'nomination-vote.needed': 'of {needed}',
	'nomination-vote.log.by': 'Nominated by',
	'nomination-vote.log.host': 'The {Host}',
	'nomination-vote.log.votes': { one: 'vote', other: 'votes' },
	'nomination-vote.log.needed': '{needed} needed',
	'nomination-vote.log.notSet': 'Votes not set',
	'nomination-vote.log.for': 'Votes for',
	'nomination-vote.log.result.on-the-block': 'On the block',
	'nomination-vote.log.result.tied': 'Tied',
	'nomination-vote.log.result.short': 'Not enough',
	'nomination-vote.log.result.passed': 'Passed over',
	'nomination-vote.log.result.executed': '{Eliminated}',
	'nomination-vote.setting': 'Votes on players’ devices',
	'nomination-vote.settingHelp':
		'A nomination opens a vote players raise their hands in, and in some games players nominate for themselves. On by itself while the game has a call.'
} as const;
