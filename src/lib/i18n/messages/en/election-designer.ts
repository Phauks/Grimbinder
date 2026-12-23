/**
 * The Game designer's pieces for a game of elections (src/lib/features/mode-builder/elections):
 * its rounds, cards and tracks or quests, and ways to win. What every game the app runs has is in
 * `table-designer.ts`, and names of the format's own fields in `modes.ts` with every other part's.
 */
export const electionDesigner = {
	'election-designer.played': 'How it’s played',
	'election-designer.played.board': 'Days and nights',
	'election-designer.played.boardAbout': 'A host runs it on the board, as Werewolf plays',
	'election-designer.played.election': 'Elections',
	'election-designer.played.electionAbout':
		'The app runs it: nominate, vote, play cards, as Crooked Council and Dry County play',
	'election-designer.startFrom': 'Start from',

	'election-designer.teams': 'Teams',
	'election-designer.roles': 'Roles',
	'election-designer.dealing': 'Dealing',
	'election-designer.rounds': 'Elections',
	'election-designer.tracks': 'Cards and tracks',
	'election-designer.quests': 'Quests',

	'election-designer.newCard': 'New card',

	'election-designer.sizeOne': '{from} players',
	'election-designer.size': '{from} to {to} players',
	'election-designer.tableSize': 'Table size',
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

	'election-designer.form.elect': 'Nominated and elected',
	'election-designer.form.nominate': 'The leader nominates',
	'election-designer.form.votes': 'Everyone votes',
	'election-designer.form.discard': 'The leader discards',
	'election-designer.form.enact': 'A card is enacted',
	'election-designer.form.plays': 'The team plays its cards',
	'election-designer.form.power': 'The leader uses a power',
	'election-designer.form.veto': 'A veto is asked for',
	'election-designer.form.vetoAnswer': 'The leader answers the veto',
	'election-designer.form.name': 'The last chance is taken',
	'election-designer.form.deck': 'Cards on top of the deck',
	'election-designer.form.enacted': 'Cards already on their tracks',
	'election-designer.form.leader': 'Who leads this round',
	'election-designer.form.wins': 'A team wins',
	'election-designer.form.goesOn': 'The game goes on',
	'election-designer.form.onTrack': 'Cards on a track',
	'election-designer.form.failed': 'Failed votes in a row',
	'election-designer.form.leads': 'Who leads',
	'election-designer.form.deals': 'How many are dealt',
	'election-designer.form.probe': 'Any question',

	'election-designer.step.elect': '{seats} nominated and elected',
	'election-designer.step.nominate': '{leader} nominates {seats}',
	'election-designer.step.votes': 'Votes for: {seats}',
	'election-designer.step.discard': '{leader} discards {card}',
	'election-designer.step.enact': '{card} is enacted',
	'election-designer.step.plays': 'The team plays {cards}',
	'election-designer.step.power': '{leader} uses the power',
	'election-designer.step.powerOn': '{leader} uses the power on {seat}',
	'election-designer.step.veto': 'A veto is asked for',
	'election-designer.step.vetoYes': '{leader} agrees to the veto',
	'election-designer.step.vetoNo': '{leader} refuses the veto',
	'election-designer.step.name': '{seat} is named',
	'election-designer.step.deck': 'On top of the deck: {cards}',
	'election-designer.step.enacted': 'Already on the tracks: {cards}',
	'election-designer.step.leader': '{seat} leads this round',
	'election-designer.check.onTrack': '{card} cards on the track: {count}',
	'election-designer.check.failed': 'Failed votes in a row: {count}',
	'election-designer.check.leads': '{seat} leads',

	'election-designer.win': 'win {ways}',
	'election-designer.win.track': 'on {count} {card} cards',
	'election-designer.win.quests': 'on {count} {card} quests',
	'election-designer.win.elected': 'when {role} is elected {partner} after {count} {card} cards',
	'election-designer.win.killed': 'when {role} is killed',
	'election-designer.win.failed': 'on {count} failed votes in a row',
	'election-designer.win.named': 'when {role} finds {target}'
} as const;
