/** The call that reads the games an account played in (Trevor, 2026-12-26). */
import {
	PLAYED_API,
	type KeyedPlayed,
	type KeyedPlayedGames
} from '#lib/core/protocol/history/played-game.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import type { ApiCall } from './guide.ts';
import { versioned } from './version.ts';

export const HISTORY_CALL: ApiCall = {
	id: 'games-played',
	name: 'Games you played in',
	method: 'GET',
	path: versioned(PLAYED_API),
	about: 'The finished games in your History, As player.',
	needs: 'history.games:read',
	notes: ['It names nobody. Games you ran as Storyteller aren’t in it yet.'],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedPlayedGames>({ games: { type: 'list of games', about: 'Newest first.' } })
		},
		{
			title: 'Each game',
			fields: rows<KeyedPlayed>({
				game: { type: 'game ID', about: 'The game played.' },
				script: { type: 'text', optional: true, about: 'The script’s name.' },
				endedAt: { type: 'time', about: 'When it ended, in milliseconds since the start of 1970.' },
				winner: { type: 'team ID', optional: true, about: 'The team that won.' },
				reason: { type: 'text', optional: true, about: 'How it ended.' },
				day: { type: 'number', optional: true, about: 'The day it ended on.' },
				team: { type: 'team ID', optional: true, about: 'Your team.' },
				character: { type: 'character ID', optional: true, about: 'Your character.' },
				characterName: {
					type: 'text',
					optional: true,
					about: 'Its name, for a character that came with the script.'
				}
			})
		}
	],
	example: {
		path: versioned(PLAYED_API),
		answer: {
			games: [
				{
					game: 'last-orders',
					script: 'Friday Mix',
					endedAt: 1798243200000,
					winner: 'good',
					day: 4,
					team: 'good',
					character: 'last-orders/barkeep'
				}
			]
		} satisfies KeyedPlayedGames
	}
};
