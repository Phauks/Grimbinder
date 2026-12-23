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
		'The app runs it: one night, then one vote, as Before Sunup and The Pie Thief play',
	'table-designer.played.word': 'Secret word',
	'table-designer.played.wordAbout':
		'The app runs it: someone doesn’t know the word, as Imposter and Crossed Wires play',
	'table-designer.played.ask': 'Questions',
	'table-designer.played.askAbout':
		'The app runs it: ask about a word, then find who knew it, as Leading Question and Moonword play',
	'table-designer.played.place': 'Places',
	'table-designer.played.placeAbout':
		'The app runs it: one player doesn’t know where everyone is, as Out of Place plays',
	'table-designer.played.quick': 'Quick guesses',
	'table-designer.played.quickAbout':
		'The app runs it: guess words against the clock, as Under Your Hat plays',
	'table-designer.played.bluff': 'Made-up answers',
	'table-designer.played.bluffAbout':
		'The app runs it: pick out the fake answers, as Fool’s Gold plays',
	'table-designer.played.rooms': 'Two rooms',
	'table-designer.played.roomsAbout':
		'The app runs it: two rooms trade players each round, as Two Cabins plays',
	'table-designer.startFrom': 'Start from',
	'table-designer.start.tracks': 'Cards on tracks',
	'table-designer.start.quests': 'Quests',
	'table-designer.start.cards': 'Cards',
	'table-designer.start.dice': 'Dice',
	'table-designer.start.once': 'One vote',
	'table-designer.start.won': 'Votes until a side wins',
	'table-designer.start.draw': 'One drawing',
	'table-designer.start.search': 'Find who knew the word',
	'table-designer.start.counted': 'A set number of answers',
	'table-designer.start.places': 'Secret place',
	'table-designer.start.quick': 'Guess the word',
	'table-designer.start.bluff': 'One true answer',
	'table-designer.start.rooms': 'Two rooms',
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
