/**
 * How each game played without a board ended, as History keeps it (Trevor, 2026-12-18: History
 * should "better reflect multi-faceted nature of games that can be played"): a finished round or
 * game as a `TableResult` (`table-records.ts`). Each game's name and teams are its entry in
 * `modes/table-games.ts`.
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
import { rulesOf as nightRulesOf, type NightResult } from '#lib/core/one-night/night.ts';
import { diceOf, roleOf as nightRole, teamOf, type NightRules } from '#lib/core/one-night/rules.ts';
import type { TableResult, TableSeat } from '#lib/core/stats/index.ts';
import type { FakeArtistGame } from '#lib/core/word-games/fake-artist.ts';
import { leaders, type HeadsUpGame } from '#lib/core/word-games/heads-up.ts';
import { isOver, winners, type SoundsFishyGame } from '#lib/core/word-games/sounds-fishy.ts';
import type { ImposterGame } from '#lib/core/word-games/imposter.ts';
import { roleOf as insiderRole, type InsiderGame } from '#lib/core/word-games/insider.ts';
import type { SpyfallGame } from '#lib/core/word-games/spyfall.ts';
import type { UndercoverGame } from '#lib/core/word-games/undercover.ts';
import { roleOf as werewordsRole, type WerewordsGame } from '#lib/core/word-games/werewords.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Two sides: the one seat on `alone`'s team, and everyone else on `rest`'s. */
function oneAgainstAll(
	game: string,
	players: readonly string[],
	seat: number,
	alone: { role: string; team: string; name: PlainMessageKey },
	rest: { role: string; team: string; name: PlainMessageKey },
	aloneWon: boolean
): TableResult {
	return {
		game,
		winner: aloneWon ? alone.team : rest.team,
		rounds: 0,
		seats: players.map((name, i) => {
			const side = i === seat ? alone : rest;
			return {
				name,
				role: side.role,
				roleName: t(side.name),
				team: side.team,
				won: (i === seat) === aloneWon
			};
		})
	};
}

const PLAYER = { role: 'player', team: 'players', name: 'history.role.player' } as const;

export function imposterResult(game: ImposterGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done') return undefined;
	const imposter = { role: 'imposter', team: 'imposter', name: 'history.team.imposter' } as const;
	return oneAgainstAll(
		'imposter',
		game.players,
		round.imposter,
		imposter,
		PLAYER,
		round.outcome !== 'caught'
	);
}

export function spyfallResult(game: SpyfallGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done') return undefined;
	const spy = { role: 'spy', team: 'spy', name: 'word-games.spy' } as const;
	const spyWon = round.outcome !== 'caught' && round.outcome !== 'missed';
	return oneAgainstAll('spyfall', game.players, round.spy, spy, PLAYER, spyWon);
}

export function insiderResult(game: InsiderGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done') return undefined;
	// The word lost: everyone loses (rulebook); caught: the Master and Commons win.
	const winner =
		round.outcome === 'lost' ? undefined : round.outcome === 'caught' ? 'commons' : 'insider';
	return {
		game: 'insider',
		...(winner ? { winner } : {}),
		rounds: 0,
		seats: game.players.map((name, seat) => {
			const role = insiderRole(game, seat);
			const side = role === 'insider' ? 'insider' : 'commons';
			return {
				name,
				role,
				roleName: t(`word-games.role.${role}`),
				team: side,
				won: side === winner
			};
		})
	};
}

export function werewordsResult(game: WerewordsGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done') return undefined;
	const winner =
		round.outcome === 'named' || round.outcome === 'escaped' ? 'werewolves' : 'village';
	return {
		game: 'werewords',
		winner,
		rounds: 0,
		seats: game.players.map((name, seat) => {
			const role = werewordsRole(game, seat);
			const side = role === 'werewolf' ? 'werewolves' : 'village';
			return {
				name,
				role,
				roleName: t(`word-games.role.${role}`),
				team: side,
				won: side === winner
			};
		})
	};
}

const UNDERCOVER_ROLE = {
	civilian: 'history.role.civilian',
	undercover: 'history.role.undercover',
	'mr-white': 'word-games.mrWhite'
} as const;

export function undercoverResult(game: UndercoverGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done' || !round.winner) return undefined;
	const { winner } = round;
	return {
		game: 'undercover',
		winner,
		rounds: round.clueRound,
		seats: game.players.map((name, seat) => {
			const role = round.roles[seat];
			const side = role === 'civilian' ? 'civilians' : role;
			// Mr. White wins with the Undercover side, or alone by guessing the word.
			const won =
				winner === 'civilians'
					? side === 'civilians'
					: winner === 'undercover'
						? side !== 'civilians'
						: side === 'mr-white';
			return {
				name,
				role,
				roleName: t(UNDERCOVER_ROLE[role]),
				team: side,
				won,
				dead: round.out.includes(seat)
			};
		})
	};
}

export function fakeArtistResult(game: FakeArtistGame): TableResult | undefined {
	const { round } = game;
	if (round.phase !== 'done') return undefined;
	const fakeWon = round.outcome !== 'caught';
	return {
		game: 'fake-artist',
		winner: fakeWon ? 'fake' : 'artists',
		rounds: 0,
		seats: game.players.map((name, seat): TableSeat => {
			// The Question Master scores with the Fake Artist (rulebook).
			if (seat === round.fake || seat === round.master) {
				const fake = seat === round.fake;
				return {
					name,
					role: fake ? 'fake' : 'master',
					roleName: t(fake ? 'word-games.fakeArtist' : 'word-games.questionMaster'),
					team: 'fake',
					won: fakeWon
				};
			}
			return {
				name,
				role: 'artist',
				roleName: t('history.role.artist'),
				team: 'artists',
				won: !fakeWon
			};
		})
	};
}

/** Everyone for themselves: `won` has the most points, and no side wins. */
const mostPoints = (game: string, players: readonly string[], won: number[]): TableResult => ({
	game,
	rounds: 0,
	seats: players.map((name, seat) => ({
		name,
		role: PLAYER.role,
		roleName: t(PLAYER.name),
		team: PLAYER.team,
		won: won.includes(seat)
	}))
});

/** Whoever leads once the round is over won. */
export const headsUpResult = (game: HeadsUpGame): TableResult | undefined =>
	game.turn.phase === 'done' ? mostPoints('heads-up', game.players, leaders(game)) : undefined;

/** Whoever has the most points once everyone has guessed as often as agreed won. */
export const soundsFishyResult = (game: SoundsFishyGame): TableResult | undefined =>
	isOver(game) ? mostPoints('sounds-fishy', game.players, winners(game)) : undefined;

/** The side that won a one night game; none when several did, or no one. */
function nightWinner(rules: NightRules, { sides, roles }: NightResult): { winner?: string } {
	const teams = new Set([...sides, ...roles.map((role) => teamOf(rules, role))]);
	return teams.size === 1 ? { winner: [...teams][0] } : {};
}

export function cardNightResult(game: CardGame): TableResult | undefined {
	if (game.phase !== 'done') return undefined;
	const rules = nightRulesOf(game);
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
	const rules = nightRulesOf(game);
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
