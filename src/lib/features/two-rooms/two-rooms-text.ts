/**
 * Two Rooms and a Boom's words on screen: each card's name and goal, a team's colour, and
 * why a game can't start yet. The words are the app's own (i18n two-rooms.*).
 */
import {
	MAX_PLAYERS,
	MIN_PLAYERS,
	ROUND_SECONDS,
	SMALL_TABLE,
	setupProblem,
	type Prediction,
	type Team,
	type TwoRoomsSetup
} from '#lib/core/two-rooms/two-rooms.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

const plain = (key: string): string => (t as (key: MessageKey) => string)(key as MessageKey);

export const cardName = (id: string): string => plain(`two-rooms.card.${id}`);
export const cardGoal = (id: string): string => plain(`two-rooms.goal.${id}`);
export const colourName = (team: Team): string => t(`two-rooms.colour.${team}`);

export const predictionName = (answer: Prediction): string =>
	answer === 'none' ? t('two-rooms.neither') : t(`two-rooms.team.${answer}`);

/** Why `setup` can't start with `players` players, in words; none when it can. */
export function setupProblemText(players: number, setup: TwoRoomsSetup): string | undefined {
	switch (setupProblem(players, setup)) {
		case 'players':
			return t('two-rooms.problem.players', {
				game: t('two-rooms.name'),
				least: MIN_PLAYERS,
				most: MAX_PLAYERS
			});
		case 'rounds':
			return t('two-rooms.problem.rounds', { count: SMALL_TABLE });
		case 'clock':
			return t('two-rooms.problem.clock', {
				least: ROUND_SECONDS.min,
				most: ROUND_SECONDS.max / 60
			});
		case 'extras':
			return t('two-rooms.problem.extras');
		default:
			return undefined;
	}
}
