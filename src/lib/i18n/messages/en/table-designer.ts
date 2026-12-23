/**
 * What the Game designer's pieces share for every kind of game the app runs itself
 * (src/lib/features/mode-builder/table): how a game is played, and its teams, roles and dealing.
 */
export const tableDesigner = {
	'table-designer.played': 'How it’s played',
	'table-designer.played.board': 'Days and nights',
	'table-designer.played.boardAbout': 'A host runs it on the board, as Werewolf plays',
	'table-designer.played.election': 'Elections',
	'table-designer.played.electionAbout':
		'The app runs it: nominate, vote, play cards, as Crooked Council and Dry County play',
	'table-designer.played.oneNight': 'One night',
	'table-designer.played.oneNightAbout':
		'The app runs it: one night, then one vote, as One Night and Cheese Thief play',
	'table-designer.played.word': 'Secret word',
	'table-designer.played.wordAbout':
		'The app runs it: someone doesn’t know the word, as Imposter and Crossed Wires play',
	'table-designer.startFrom': 'Start from',
	'table-designer.teams': 'Teams',
	'table-designer.roles': 'Roles',
	'table-designer.dealing': 'Dealing',
	'table-designer.wins': 'Ways to win',
	'table-designer.newTeam': 'New team',
	'table-designer.newRole': 'New role',
	'table-designer.add': 'Add',
	'table-designer.addTo': 'Add: {list}',
	'table-designer.remove': 'Remove {name}',
	'table-designer.players': '{count} players',
	'table-designer.dealt': 'Dealt',
	'table-designer.cardAt': 'Card {number}',
	'table-designer.removeCardAt': 'Remove card {number}',
	'table-designer.addCard': 'Add a card'
} as const;
