/**
 * The name of each game played on its own screen (`table-games.ts`). Kept with nothing else, so the Worker can name a game in a
 * link's preview (worker/link-preview.ts) without the screens.
 */
export const TABLE_GAME_NAMES = {
	undercover: 'word-games.undercover',
	spyfall: 'word-games.spyfall',
	insider: 'word-games.insider',
	werewords: 'word-games.werewords',
	'fake-artist': 'word-games.fake-artist',
	'heads-up': 'word-games.heads-up',
	'sounds-fishy': 'word-games.sounds-fishy',
	'one-night': 'one-night.oneNight',
	'cheese-thief': 'one-night.cheeseThief',
	'two-rooms': 'two-rooms.name'
} as const;

export type NamedTableGame = keyof typeof TABLE_GAME_NAMES;
