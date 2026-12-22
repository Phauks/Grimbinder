/**
 * The Game designer's pieces for a game of elections (src/lib/features/mode-builder/elections):
 * its teams, roles, dealing, rounds, cards and tracks or quests, and ways to win. Names of the
 * format's own fields are in `modes.ts` with every other part's.
 */
export const electionDesigner = {
	'election-designer.played': 'How it’s played',
	'election-designer.played.board': 'Days and nights',
	'election-designer.played.boardAbout': 'A host runs it on the board, as Werewolf plays',
	'election-designer.played.election': 'Elections',
	'election-designer.played.electionAbout':
		'The app runs it: nominate, vote, play cards, as Secret Hitler and Avalon play',
	'election-designer.startFrom': 'Start from',

	'election-designer.teams': 'Teams',
	'election-designer.roles': 'Roles',
	'election-designer.dealing': 'Dealing',
	'election-designer.rounds': 'Elections',
	'election-designer.tracks': 'Cards and tracks',
	'election-designer.quests': 'Quests',
	'election-designer.wins': 'Ways to win',

	'election-designer.newTeam': 'New team',
	'election-designer.newRole': 'New role',
	'election-designer.newCard': 'New card',
	'election-designer.add': 'Add',
	'election-designer.addTo': 'Add: {list}',
	'election-designer.remove': 'Remove {name}',

	'election-designer.players': '{count} players',
	'election-designer.sizeOne': '{from} players',
	'election-designer.size': '{from} to {to} players',
	'election-designer.tableSize': 'Table size',
	'election-designer.dealt': 'Dealt',
	'election-designer.cardsOf': '{card} cards',

	'election-designer.spaces': { one: '{count} space', other: '{count} spaces' },
	'election-designer.spacesOf': 'Spaces on the {card} track',
	'election-designer.space': '{card}, space {number}',
	'election-designer.powerFor': 'Power for {size}',
	'election-designer.vetoHere': 'Veto opens here',
	'election-designer.electedHere': '{role} elected {partner} wins from here',
	'election-designer.electedFrom': '{role} elected wins from here',

	'election-designer.quest': 'Quest {number} with {count} players',
	'election-designer.teamSize': 'Players on the team',
	'election-designer.failsToSink': 'Fail cards to sink it',
	'election-designer.failsFrom': 'More than one from',

	'election-designer.fullTrack': 'A full track',
	'election-designer.fullTrackAbout': 'Wins for its card’s team',
	'election-designer.topCard': 'The top card is enacted',
	'election-designer.killed': '{role} killed: {team} win',
	'election-designer.namer': 'Who names a player',
	'election-designer.target': 'Who they must find',

	'election-designer.flow.deal': 'Each player gets a secret role',
	'election-designer.flow.nominate': 'Nominate',
	'election-designer.flow.nominateOne': 'The {leader} nominates a {partner}',
	'election-designer.flow.nominateTeam': 'The {leader} picks a team',
	'election-designer.flow.vote': 'Vote',
	'election-designer.flow.voteCard':
		'Everyone votes at once. {count} failed in a row enact the top card',
	'election-designer.flow.voteWin':
		'Everyone votes at once. {count} failed in a row, and {team} win',
	'election-designer.flow.enact': 'Enact',
	'election-designer.flow.enactLine':
		'The {leader} draws {count} and discards 1. The {partner} enacts 1 of the rest',
	'election-designer.flow.power': 'Power',
	'election-designer.flow.powerLine': 'The space just filled may give the {leader} a power',
	'election-designer.flow.quest': 'Quest',
	'election-designer.flow.questLine': 'Each player on the team plays one card face down',

	'election-designer.win': 'win {ways}',
	'election-designer.win.track': 'on {count} {card} cards',
	'election-designer.win.quests': 'on {count} {card} quests',
	'election-designer.win.elected': 'when {role} is elected {partner} after {count} {card} cards',
	'election-designer.win.killed': 'when {role} is killed',
	'election-designer.win.failed': 'on {count} failed votes in a row',
	'election-designer.win.named': 'when {role} finds {target}'
} as const;
