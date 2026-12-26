/** The calls that read the games an account played in, and what players said of those it ran. */
import { ACCOLADES, MAX_RATING } from '#lib/core/feedback/index.ts';
import {
	FEEDBACK_API,
	type KeyedFeedback,
	type KeyedFeedbackGame,
	type KeyedFeedbackGames
} from '#lib/core/protocol/history/keyed-feedback.ts';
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

const STARS = `Half stars, up to ${MAX_RATING}.`;

export const FEEDBACK_CALL: ApiCall = {
	id: 'feedback',
	name: 'Feedback you got',
	method: 'GET',
	path: versioned(FEEDBACK_API),
	about: 'What players said of the games you ran as Storyteller.',
	needs: 'history.feedback:read',
	notes: [
		'It never says who wrote it, even if they told you. A comment can still show who they are, so take care where you put it.'
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedFeedbackGames>({
				games: { type: 'list of games', about: 'Newest first. It doesn’t say which game each was.' }
			})
		},
		{
			title: 'Each game',
			fields: rows<KeyedFeedbackGame>({
				feedback: { type: 'list of feedback', about: 'One for each player who sent some.' }
			})
		},
		{
			title: 'Each player’s feedback',
			fields: rows<KeyedFeedback>({
				rating: { type: 'number', optional: true, about: `The game. ${STARS}` },
				storyteller: { type: 'number', optional: true, about: `The Storyteller. ${STARS}` },
				accolades: {
					type: 'list of text',
					about: `Any of ${ACCOLADES.map(({ id }) => id).join(', ')}.`
				},
				comment: { type: 'text', optional: true, about: 'What they wrote.' }
			})
		}
	],
	example: {
		path: versioned(FEEDBACK_API),
		answer: {
			games: [
				{
					feedback: [
						{ rating: 4.5, storyteller: 5, accolades: ['pacing'], comment: 'What a final day!' }
					]
				}
			]
		} satisfies KeyedFeedbackGames
	}
};
