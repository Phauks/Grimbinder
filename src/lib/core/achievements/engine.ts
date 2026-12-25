/**
 * Works out what a person has earned from the games they took part in. Nothing is stored:
 * like History's stats, it is worked out again from the records each time, so a changed or
 * new achievement also counts games played before it existed.
 */
import { currentGameId } from '#lib/core/data/ruleset/moved-games.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import type { Achievement, AchievementSet, Check, Earned, GameFacts, TakenPart } from './types.ts';

/** The characters the player's seat had during the game. */
export function charactersOf(game: TakenPart): CharacterId[] {
	return [...new Set(game.seat?.held.map((c) => c.characterId))];
}

/**
 * Whether the player's seat had the character a set names. A game played without a board records
 * its roles as `<game>/<role>` (`stats/table-record.ts`), by the id the game had then; a set
 * names the role alone.
 */
const played = (game: TakenPart, character: CharacterId) =>
	charactersOf(game).some(
		(id) => id === character || id.slice(id.lastIndexOf('/') + 1) === character
	);

/** Whether the player's team at the end was the team that won. */
const wonGame = ({ seat, winner }: TakenPart): boolean =>
	seat?.team !== undefined && seat.team === winner;

/** Whether the player's seat changed character, or alignment, during the game. */
function changed(game: TakenPart, what: 'character' | 'alignment'): boolean {
	const values = game.seat?.held.map((c) => (what === 'character' ? c.characterId : c.alignment));
	return new Set(values?.filter((v) => v !== undefined)).size > 1;
}

/** True when every fact given holds for the game. */
function factsHold(facts: GameFacts, game: TakenPart): boolean {
	const { ruleCharacter, characterInPlay, endReason, minPlayers, minDays } = facts;
	if (ruleCharacter !== undefined && !game.ruleCharacters.includes(ruleCharacter)) return false;
	if (characterInPlay !== undefined && !game.inPlay.includes(characterInPlay)) return false;
	if (endReason !== undefined && game.endReason !== endReason) return false;
	if (facts.finalThree && !game.finalThree) return false;
	if (minPlayers !== undefined && game.players < minPlayers) return false;
	return minDays === undefined || game.days >= minDays;
}

const asPlayer = (game: TakenPart) => game.seat !== undefined;

/** Whether one game counts towards the check. */
function counts(check: Check, game: TakenPart): boolean {
	switch (check.kind) {
		case 'playedAs':
			return played(game, check.character);
		case 'playedType':
			// A game without a board has no types past its roles: a set may name one here too.
			return (
				(!!game.seat?.types.includes(check.type) || played(game, check.type)) &&
				(!check.won || wonGame(game))
			);
		case 'playedTeam':
			return (
				!!game.seat?.held.some((c) => c.alignment === check.team) && (!check.won || wonGame(game))
			);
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
const byEnd = (games: readonly TakenPart[]) => [...games].sort((a, b) => a.endedAt - b.endedAt);

/** Only the games of the set's own game count towards it, by the id it has now or had before. */
const ofGame = (set: AchievementSet, games: readonly TakenPart[]) =>
	games.filter((game) => currentGameId(game.game) === currentGameId(set.game));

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
		return completing ? [{ id: achievement.id, earnedAt: completing.endedAt }] : [];
	});
}
