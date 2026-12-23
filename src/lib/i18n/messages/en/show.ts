/** Show to player: the full-screen player view and its character chooser. */
export const show = {
	'show.chosen': 'Chosen',
	'show.remove': 'Remove {name}',
	'show.removeInPlay': 'Remove {name}, in play',
	'show.inPlay': 'In play',
	'show.notInPlayOnly': 'Not in play only',
	'show.teamOnly': '{team} only',
	'show.random': 'Random',
	'show.shownToPlayer': 'Shown to player',
	'show.card': 'Card {number} of {count}',
	'show.cards': 'Cards',
	'show.previousCard': 'Previous card',
	'show.nextCard': 'Next card',
	'show.failed': "Couldn't show this.",
	'show.cover': 'Cover the screen',
	'show.covered': 'Screen covered',
	'show.byAuthor': 'by {author}',
	'show.playerView': 'Player view',
	'show.evil.title': 'Cards to show',
	'show.evil.chooseBluffs': 'Choose bluffs',
	'show.evil.inPlay': 'In play: replace',
	// A player who believes they are the Demon (the Lunatic), from the mockup Trevor approved
	// (2026-10-29).
	'show.evil.believerTitle': 'Sell the {demon_one}',
	'show.evil.as': 'As the',
	'show.evil.choose': 'Choose',
	'show.evil.edit': 'Edit',
	'show.evil.chose': 'chose',
	'show.evil.decoyChose': 'The decoy chose',
	'show.evil.add': 'Add {name}',
	'show.evil.hidden': 'in play: the {demon_one} and {minion_many} don’t learn each other',
	// A jinx has the Demon's players learn who is good (the Magician with Legion, L117).
	'show.evil.good': 'These players are good',
	'show.evil.groups':
		'in play: wake the {demon_one} players in separate groups, and leave this player out',
	// A jinx keeps a Minion beside the Demon from it (the Magician with the Marionette, L119).
	'show.evil.neighbourHidden':
		'alive: the {demon_one} doesn’t learn which neighbour is this {minion_one}, so leave them out',
	// Fair-play warnings (FairPlayNotice), in Trevor's own words (2026-10-27).
	'show.fairPlay.secret':
		'This is for your eyes only. Please do not screenshot, photograph, or otherwise share this screen in any way that could compromise the integrity of this game.',
	'show.fairPlay.short': 'This is for your eyes only.',
	'show.fairPlay.title': 'Do Not Share With Players',
	'show.fairPlay.message':
		'Only send what the {Host} needs to know. Never use this to get around the rules or pass on secret information.',
	// The look on a player's seat (Trevor, 2026-10-29: a warning, not a lock during the game).
	'show.fairPlay.profile':
		'Everyone at the table sees this on your seat. Never change it during a game to hint at a character, or in any way that could compromise the integrity of this game.',
	// The info button that holds it in the Profile (Trevor, 2026-11-16: "so it isn't so loud").
	'show.fairPlay.profileTitle': 'Fair play',
	'show.fairPlay.watchLead':
		'You will see everything the {Host} sees: every character, reminder and note. You promise that:',
	'show.fairPlay.watchCheat': 'You won’t use it to cheat, or to help anyone playing.',
	'show.fairPlay.watchShare': 'You won’t tell or show any player what you see.',
	'show.fairPlay.watchIntegrity': 'You won’t do anything that spoils the game for its players.',
	'show.shownTo.heading': 'Valid Information',
	'show.shownTo.sees': 'is shown',
	'show.toPlayer': 'Show to player',
	'show.evilLearns.named': 'Character named',
	// A night step on its player's own device, in an online game (Trevor, 2026-12-23).
	'show.send.to': 'Send to',
	'show.send.toCount': { one: 'Send to {count} player', other: 'Send to {count} players' },
	'show.send.choose': 'Send to a player',
	'show.send.takeBack': 'Take back',
	'show.send.seen': 'Seen',
	'show.send.chose': 'They chose',
	'show.send.named': 'Name the character on the card',
	'show.send.ask': 'Ask',
	'show.send.asked': 'Asked',
	'show.send.noOne': 'No one',
	'show.send.place': 'Place',
	// The same on the player's own board.
	'show.send.choosePlayers': { one: 'Choose {count} player', other: 'Choose {count} players' }
} as const;
