/** What the panel says; everything about a game arrives in the streamer's own words. */
export const WORDS = {
	script: 'Script',
	votes: 'Votes',
	players: 'Players',
	noGame: 'No game right now',
	noScript: 'This game has no script',
	noVotes: 'No votes yet',
	alive: (count: number) => `${count} alive`,
	playing: (count: number) => (count === 1 ? '1 player' : `${count} players`),
	player: (number: number) => `Player ${number}`,
	dead: 'Dead',
	count: (votes: number) => (votes === 1 ? '1 vote' : `${votes} votes`),
	countOf: (votes: number, needed: number) => `${votes} of ${needed} votes`,
	share: (share: number) => `${share}%`,
	how: 'Type !guess and a name in chat',
	madeWith: (app: string) => `Made with ${app}`,
	setUp: 'Set up the panel',
	steps: (app: string) => [
		`In ${app}, open Extensions, then Twitch, and connect this channel.`,
		'Turn on Viewer panel.',
		'Stream a game. The panel fills in by itself.'
	],
	open: (app: string) => `Open ${app}`,
	try: 'See how it looks',
	tryHow: 'Shows a made-up game to everyone who opens the panel.',
	showSample: 'Show a made-up game',
	clearSample: 'Clear it',
	shown: 'The made-up game is on your panel.',
	cleared: 'Your panel is empty again.'
};
