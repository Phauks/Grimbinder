/**
 * How each game played without a board ended, as History keeps it (Trevor, 2026-12-18: History
 * should "better reflect multi-faceted nature of games that can be played"): who won a finished
 * round or game, and what everyone was, as a `TableResult`. Not in `index.ts`: it reads every
 * family of game, which most screens don't need.
 */
import { roleOf } from '#lib/core/elections/rules.ts';
import { rulesOf, type ElectionGame } from '#lib/core/elections/game.ts';
import { result as cardResult, roleAtDawn, type CardGame } from '#lib/core/one-night/cards.ts';
import {
	endSeats,
	followers,
	result as diceResult,
	type DiceGame
} from '#lib/core/one-night/dice.ts';
import { type NightResult } from '#lib/core/one-night/night.ts';
import { diceOf, roleOf as nightRole, teamOf, type NightRules } from '#lib/core/one-night/rules.ts';
import { winnersOf, type TrickGame } from '#lib/core/trick-games/game.ts';
import type { TableResult } from './table-record.ts';
import { askRoleAt, askWinner, sideAt, type AskGame } from '#lib/core/word-games/ask.ts';
import { roleAt, roundWinners, type ClueGame } from '#lib/core/word-games/clues.ts';
import { isOver, winners, type BluffGame } from '#lib/core/word-games/bluff.ts';
import { leaders, type QuickGame } from '#lib/core/word-games/quick.ts';
import { placeRoleAt, placeWinner, type PlaceGame } from '#lib/core/word-games/place.ts';
import { oddRoles, restOf } from '#lib/core/word-games/rules.ts';

/** A secret word game's round, by its file: which side won it, and what everyone was. */
export function clueResult(game: ClueGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done' || !round.outcome) return undefined;
	const rules = game.rules;
	const [odd] = oddRoles(rules);
	const goesOn = rules.vote.until === 'won';
	const wonBy = {
		caught: restOf(rules),
		escaped: odd,
		guessed: (typeof round.voted === 'number' ? roleAt(game, round.voted) : undefined) ?? odd
	};
	const won = roundWinners(game);
	return {
		game: game.game,
		winner: wonBy[round.outcome].alignment,
		rounds: goesOn ? round.turn : 0,
		seats: game.players.map((name, seat) => {
			const role = roleAt(game, seat);
			return {
				name,
				// Whoever writes the word sides with those who don't know it.
				role: role?.id ?? 'master',
				roleName: role?.one ?? rules.word.master?.one ?? '',
				team: (role ?? odd).alignment,
				won: won.includes(seat),
				...(goesOn ? { dead: round.out.includes(seat) } : {})
			};
		})
	};
}

/** A round of a game of places, by its file: which side won it, and what everyone was. */
export function placeResult(game: PlaceGame): TableResult | undefined {
	const winner = placeWinner(game);
	if (game.round.phase !== 'done' || winner === undefined) return undefined;
	return {
		game: game.game,
		winner,
		rounds: 0,
		seats: game.players.map((name, seat) => {
			const { id, one, alignment } = placeRoleAt(game, seat);
			return { name, role: id, roleName: one, team: alignment, won: alignment === winner };
		})
	};
}

/** A round of questions, by its game's file: which side won it, and what everyone was. */
export function askResult(game: AskGame): TableResult | undefined {
	if (game.round.phase !== 'done') return undefined;
	const winner = askWinner(game);
	return {
		game: game.game,
		...(winner === undefined ? {} : { winner }),
		rounds: 0,
		seats: game.players.map((name, seat) => {
			const role = askRoleAt(game, seat);
			const team = sideAt(game, seat);
			return {
				name,
				// Whoever answers the questions without a role sides with those who don't know the word.
				role: role?.id ?? 'master',
				roleName: role?.one ?? game.rules.questions.answerer.one,
				team,
				won: team === winner
			};
		})
	};
}

/**
 * Everyone for themselves: `won` has the most points, and no side wins. `player` is what each of
 * them was, in the app's language.
 */
const mostPoints = (
	game: { game: string; players: readonly string[] },
	won: number[],
	player: string
): TableResult => ({
	game: game.game,
	rounds: 0,
	seats: game.players.map((name, seat) => ({
		name,
		role: 'player',
		roleName: player,
		team: 'players',
		won: won.includes(seat)
	}))
});

/** Whoever leads once the round is over won. */
export const quickResult = (game: QuickGame, player: string): TableResult | undefined =>
	game.turn.phase === 'done' ? mostPoints(game, leaders(game), player) : undefined;

/** Whoever has the most points once everyone has guessed as often as agreed won. */
export const bluffResult = (game: BluffGame, player: string): TableResult | undefined =>
	isOver(game) ? mostPoints(game, winners(game), player) : undefined;

/** Whoever the file says has won once its last round is counted: the most points, or the fewest. */
export const trickResult = (game: TrickGame, player: string): TableResult | undefined =>
	game.phase === 'done' ? mostPoints(game, winnersOf(game), player) : undefined;

/** The side that won a one night game; none when several did, or no one. */
function nightWinner(rules: NightRules, { sides, roles }: NightResult): { winner?: string } {
	const teams = new Set([...sides, ...roles.map((role) => teamOf(rules, role))]);
	return teams.size === 1 ? { winner: [...teams][0] } : {};
}

export function cardNightResult(game: CardGame): TableResult | undefined {
	if (game.phase !== 'done') return undefined;
	const rules = game.rules;
	const result = cardResult(game);
	const roleAt = roleAtDawn(game);
	return {
		game: game.game,
		...nightWinner(rules, result),
		rounds: 0,
		seats: game.players.map((name, seat) => {
			const role = roleAt(seat);
			return {
				name,
				role,
				roleName: nightRole(rules, role).one,
				team: teamOf(rules, role),
				won: result.winners.includes(seat),
				dead: game.out?.includes(seat) ?? false
			};
		})
	};
}

export function diceNightResult(game: DiceGame): TableResult | undefined {
	if (game.phase !== 'done') return undefined;
	const rules = game.rules;
	const result = diceResult(game);
	const joined = followers(game);
	const seats = endSeats(game);
	return {
		game: game.game,
		...nightWinner(rules, result),
		rounds: 0,
		seats: game.players.map((name, seat) => {
			const { role, team } = seats[seat];
			const follower = joined.includes(seat) ? diceOf(rules).followers?.one : undefined;
			return {
				name,
				role: follower ? 'follower' : role,
				roleName: follower ?? nightRole(rules, role).one,
				team,
				won: result.winners.includes(seat)
			};
		})
	};
}

export function electionResult(game: ElectionGame): TableResult | undefined {
	if (game.phase !== 'over' || !game.winner) return undefined;
	const rules = rulesOf(game);
	const winner = game.winner.team;
	return {
		game: game.game,
		winner,
		rounds: game.round,
		seats: game.names.map((name, seat) => {
			const role = roleOf(rules, game.roles[seat]);
			const side = role?.alignment ?? '';
			return {
				name,
				role: game.roles[seat],
				roleName: role?.one ?? game.roles[seat],
				team: side,
				won: side === winner,
				dead: game.dead[seat]
			};
		})
	};
}
