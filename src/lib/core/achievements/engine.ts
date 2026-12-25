/**
 * Works out what a person has earned from the games they took part in. Nothing is stored:
 * like History's stats, it is worked out again from the records each time, so a changed or
 * new achievement also counts games played before it existed.
 */
import { currentGameId } from '#lib/core/data/ruleset/moved-games.ts';
import type { Alignment, CharacterId } from '#lib/core/data/index.ts';
import { playerCount, type RecordCharacter } from '#lib/core/stats/index.ts';
import type { Achievement, AchievementSet, Check, Earned, GameFacts, TakenPart } from './types.ts';

/**
 * Everything the player's seat had during the game, each once: a character or alignment it
 * was changed to counts as much as the one it started with (Trevor, 2026-10-27).
 */
function heldBy(game: TakenPart): RecordCharacter[] {
	if (game.seatId === undefined) return [];
	const seat = game.record.seats.find((s) => s.seatId === game.seatId);
	if (!seat) return [];
	return [seat.start, ...(seat.held ?? []), seat.end].filter((c) => c !== undefined);
}

/** The characters the player's seat had during the game. */
export function charactersOf(game: TakenPart): CharacterId[] {
	return [...new Set(heldBy(game).map((c) => c.characterId))];
}

/**
 * Whether the player's seat had the character a set names. A game played without a board records
 * its roles as `<game>/<role>` (`stats/table-record.ts`); a set names the role alone.
 */
const played = (game: TakenPart, character: CharacterId) =>
	charactersOf(game).some((id) => id === character || id === `${game.record.game}/${character}`);

/** The character types the player's seat had during the game. */
export function typesOf(game: TakenPart): string[] {
	const types = charactersOf(game).map((id) => game.record.characters[id]?.type);
	// A game without character types (a word game) types its roles by team: none of these.
	return [...new Set(types.filter((t): t is string => t !== undefined))];
}

/** The teams (alignments) the player's seat was on during the game. */
export function teamsOf(game: TakenPart): Alignment[] {
	const teams = heldBy(game).map((c) => c.alignment);
	return [...new Set(teams.filter((t) => t !== undefined))];
}

/** Whether the player's team at the end was the team that won. */
export function wonGame(game: TakenPart): boolean {
	const seat = game.record.seats.find((s) => s.seatId === game.seatId);
	const team = seat?.end?.alignment;
	return team !== undefined && team === game.record.winner;
}

/** Whether the player's seat changed character, or alignment, during the game. */
function changed(game: TakenPart, what: 'character' | 'alignment'): boolean {
	const values = heldBy(game).map((c) => (what === 'character' ? c.characterId : c.alignment));
	return new Set(values.filter((v) => v !== undefined)).size > 1;
}

/** True when every fact given holds for the game. */
export function factsHold(facts: GameFacts, game: TakenPart): boolean {
	const r = game.record;
	if (facts.ruleCharacter !== undefined && !r.ruleCharacters.includes(facts.ruleCharacter)) {
		return false;
	}
	if (facts.characterInPlay !== undefined) {
		const id = facts.characterInPlay;
		const inPlay = r.seats.some((s) => s.start?.characterId === id || s.end?.characterId === id);
		if (!inPlay) return false;
	}
	if (facts.endReason !== undefined && r.endReason !== facts.endReason) return false;
	if (facts.finalThree && !r.finalThree) return false;
	if (facts.minPlayers !== undefined && playerCount(r) < facts.minPlayers) return false;
	if (facts.minDays !== undefined && r.days < facts.minDays) return false;
	return true;
}

const asPlayer = (game: TakenPart) => game.seatId !== undefined;

/** Whether one game counts towards the check. */
function counts(check: Check, game: TakenPart): boolean {
	switch (check.kind) {
		case 'playedAs':
			return played(game, check.character);
		case 'playedType':
			// A game without a board has no types past its roles: a set may name one here too.
			return (
				(typesOf(game).includes(check.type) || played(game, check.type)) &&
				(!check.won || wonGame(game))
			);
		case 'playedTeam':
			return teamsOf(game).includes(check.team) && (!check.won || wonGame(game));
		case 'changed':
			return changed(game, check.what);
		case 'inGame':
			return asPlayer(game) && factsHold(check.where, game);
		case 'gamesPlayed': {
			if (check.as === 'player' && !asPlayer(game)) return false;
			if (check.as === 'storyteller' && asPlayer(game)) return false;
			return check.where === undefined || factsHold(check.where, game);
		}
	}
}

/** How many matching games the check needs. */
const needed = (check: Check) => (check.kind === 'gamesPlayed' ? check.count : 1);

/** Games in the order they ended. */
const byEnd = (games: readonly TakenPart[]) =>
	[...games].sort((a, b) => a.record.endedAt - b.record.endedAt);

/** Only the games of the set's own game count towards it, by the id it has now or had before. */
const ofGame = (set: AchievementSet, games: readonly TakenPart[]) =>
	games.filter((game) => currentGameId(game.record.game) === currentGameId(set.game));

/** Progress towards one of the set's achievements: matching games so far, out of those it needs. */
export function progress(
	set: AchievementSet,
	achievement: Achievement,
	games: readonly TakenPart[]
): { have: number; need: number } {
	const need = needed(achievement.check);
	const have = ofGame(set, games).filter((game) => counts(achievement.check, game)).length;
	return { have: Math.min(have, need), need };
}

/**
 * The set's achievements earned, each dated by the end of the game that completed it, in the
 * set's order.
 */
export function earned(set: AchievementSet, games: readonly TakenPart[]): Earned[] {
	const ordered = byEnd(ofGame(set, games));
	return set.achievements.flatMap((achievement) => {
		const matching = ordered.filter((game) => counts(achievement.check, game));
		const completing = matching[needed(achievement.check) - 1];
		return completing ? [{ id: achievement.id, earnedAt: completing.record.endedAt }] : [];
	});
}
