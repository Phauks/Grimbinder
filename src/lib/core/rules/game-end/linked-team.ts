/**
 * Players who leave their teams for one of their own (`linkedDeath.ownTeam` in a rules block):
 * those with the character's reminder, when they are not all on one team. Ultimate Werewolf's
 * Lovers: "If they're on different teams, they form their own team and win only if they end up
 * the sole survivors" (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook).
 */
import type { Alignment, CharacterId } from '#lib/core/data/types.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { alignmentOf } from '#lib/core/model/selectors.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import { aliveNonTravellers, carrying } from './game-end-helpers.ts';
import type { GameEnd } from './game-end.ts';

export interface LinkedTeam {
	characterId: CharacterId;
	team: Alignment;
	seats: SeatId[];
}

/** Every such team formed in the game. */
export function linkedTeams(game: Game, characters: CharacterLookup): LinkedTeam[] {
	const placed = new Set(
		game.seating.flatMap((id) => game.seats[id].reminders.map((r) => r.characterId))
	);
	return [...placed].flatMap((characterId) => {
		const link = rulesFor(game, characterId, characters)?.linkedDeath;
		if (!link?.ownTeam) return [];
		const seats = carrying(game, characterId, link.token);
		const teams = new Set(seats.map((id) => alignmentOf(game, id)));
		return teams.size > 1 && !teams.has(undefined)
			? [{ characterId, team: link.ownTeam, seats }]
			: [];
	});
}

/** The team a player wins with: the one they were linked into, else their alignment. */
export function teamPlayedFor(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): Alignment | undefined {
	return (
		linkedTeams(game, characters).find((t) => t.seats.includes(seatId))?.team ??
		alignmentOf(game, seatId)
	);
}

/** Each linked team that has won: its players all live, and nobody else does. */
export function linkedTeamWins(game: Game, characters: CharacterLookup): GameEnd[] {
	const alive = aliveNonTravellers(game, characters);
	return linkedTeams(game, characters)
		.filter(({ seats }) => seats.length === alive.length && seats.every((id) => alive.includes(id)))
		.map(({ characterId, team, seats }) => ({
			key: `linked-alive:${characterId}:${seats.join(',')}`,
			rule: 'linked-alive' as const,
			winner: team,
			characterId,
			seats,
			wiki: rulesetOf(game.script).source,
			holds: []
		}));
}
