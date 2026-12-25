/**
 * Achievements (src/lib/features/achievements): the Achievements page, sets from the Workshop, a
 * set's Library pane and the ones a player shows on their profile (Trevor, 2026-12-18).
 * How each is earned is written here from its check, never by the set's author.
 */
export const achievements = {
	'achievements.title': 'Achievements',
	'achievements.earned': 'Earned {date}',
	'achievements.show': 'Show on your profile',
	'achievements.shown': 'Shown on your profile',
	'achievements.locked': 'Not earned yet',
	'achievements.hidden': 'Hidden achievement',
	'achievements.hiddenHow': 'Earn it to find out what it is, or reveal it now.',
	'achievements.reveal': 'Reveal',
	'achievements.sets': 'Sets',
	'achievements.allSets': 'All sets',
	'achievements.search': 'Search achievements',
	'achievements.status': 'Status',
	'achievements.status.all': 'Earned or not',
	'achievements.status.earned': 'Earned',
	'achievements.status.locked': 'Not earned yet',
	'achievements.order': 'Order',
	'achievements.order.set': "Set's order",
	'achievements.order.newest': 'Newest first',
	'achievements.order.nearest': 'Nearly earned first',
	'achievements.order.rarest': 'Rarest first',
	'achievements.share.exact': '{percent}%',
	'achievements.share.under': 'Under {percent}%',
	'achievements.share.over': 'Over {percent}%',
	'achievements.share.of': 'of people',
	'achievements.share.note':
		'Percentages are of people who share theirs. They show once {count} people do, and update once a day.',
	'achievements.unlocked': 'Achievement unlocked',
	'achievements.unlockedMore': {
		one: 'and {count} more',
		other: 'and {count} more'
	},
	'achievements.tryName': 'Just trying it out',
	'achievements.tryHow': 'This is how your next achievement will look',
	'achievements.motion': 'When you unlock one',
	'achievements.motion.play': 'Play it',
	'achievements.motion.random': 'Random',
	'achievements.motion.coin': 'Coin toss',
	'achievements.motion.doors': 'Saloon doors',
	'achievements.motion.eclipse': 'Eclipse',
	'achievements.motion.dealt': 'Dealt card',
	'achievements.motion.brand': 'Branding iron',
	'achievements.motion.sparks': 'Fireworks',
	'achievements.count.on': 'Count my achievements',
	'achievements.count.about':
		'Counts your achievements in the percentages everyone sees. Nobody can tell which ones are yours.',
	'achievements.count.signIn': 'Sign in to have your achievements counted.',
	'achievements.count.failed': "Couldn't change whether you're counted",
	'achievements.find': 'Find sets in the Workshop',
	'achievements.all': 'All achievements',
	'achievements.author': 'Author',
	'achievements.game': 'Game',
	'achievements.delete': 'Delete {name}',
	'achievements.deleteConfirm': 'Delete {name}?',
	'achievements.added': 'Added {name}',
	'achievements.count': {
		one: '{game}, {count} achievement',
		other: '{game}, {count} achievements'
	},
	'achievements.list': 'Achievements',
	'achievements.how.playedAs': 'Play a game as the {character}',
	'achievements.how.playedType': 'Play a game as {type}',
	'achievements.how.playedTypeWon': "Win a game while you're {type}",
	'achievements.how.playedTeam': 'Play a game on the {team} team',
	'achievements.how.playedTeamWon': 'Win a game on the {team} team',
	'achievements.how.changedCharacter': 'Your {role} changes during a game',
	'achievements.how.changedAlignment': 'Your team changes during a game',
	'achievements.how.inGame': 'Take part in a game {facts}',
	'achievements.how.gamesPlayed': {
		one: 'Take part in {count} game',
		other: 'Take part in {count} games'
	},
	'achievements.how.gamesPlayedWhere': {
		one: 'Take part in {count} game {facts}',
		other: 'Take part in {count} games {facts}'
	},
	'achievements.how.gamesHosted': {
		one: 'Run {count} game as the {host}',
		other: 'Run {count} games as the {host}'
	},
	'achievements.how.gamesHostedWhere': {
		one: 'Run {count} game as the {host} {facts}',
		other: 'Run {count} games as the {host} {facts}'
	},
	'achievements.fact.ruleCharacter': 'with the {character} in play',
	'achievements.fact.characterInPlay': 'with the {character} in play',
	'achievements.fact.endReason': 'that ends with {reason}',
	'achievements.fact.endCharacter': "that ends by the {character}'s ability",
	'achievements.fact.finalThree': 'where 3 players were alive at once',
	'achievements.fact.minPlayers': 'with {count} or more players',
	'achievements.fact.minDays': 'that reaches {day}',
	'achievements.fact.and': '{first} and {rest}',
	'achievements.problem.not-achievements': "This file isn't an achievements set.",
	'achievements.problem.other-format':
		'This achievements set was made for another version of the app.',
	'achievements.problem.no-id': 'This achievements set has no ID.',
	'achievements.problem.no-name': 'Give the achievements set a name.',
	'achievements.problem.too-long': "The achievements set's {where} is too long.",
	'achievements.problem.no-game': "This achievements set doesn't say which game it's for.",
	'achievements.problem.none': 'This achievements set has no achievements.',
	'achievements.problem.too-many': 'This achievements set has too many achievements (200 at most).',
	'achievements.problem.bad-achievement': "This app can't check the achievement {where}.",
	'achievements.problem.same-id': 'Two achievements are both called {where}.'
} as const;
