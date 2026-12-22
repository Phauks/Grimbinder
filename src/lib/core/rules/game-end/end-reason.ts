/**
 * How a game was won, as End game saves it (Trevor, 2026-10-18: alternate win stats need End
 * game to say how the game ended). The usual ends are the Demon's execution and just 2
 * players living (https://wiki.bloodontheclocktower.com/Glossary, "Demon", "Evil"); any other
 * is a character's own win condition, a character's ability killing the Demon (the Slayer's
 * shot, Trevor 2026-10-25), or the Storyteller's call (`other`).
 */
import type { Alignment, CharacterId } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { alignmentOf, ruleCharacterIds, trueCharacter, typeOf } from '#lib/core/model/selectors.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { aliveForEnd, aliveNonTravellers, carrying } from './game-end-helpers.ts';
import { gameEnds, type GameEnd, type GameEndOptions } from './game-end.ts';
import { linkedTeams, teamPlayedFor } from './linked-team.ts';
import { isExecution } from '#lib/core/rules/abilities/death-causes.ts';
import { wakesOtherNights } from '#lib/core/rules/night/type-step.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** `demon-dead` is the Demon's execution (saved under its first name, so old games still read). */
export type EndReason = 'demon-dead' | 'two-alive' | `character:${CharacterId}` | 'other';

const characterReason = (id: CharacterId): EndReason => `character:${id}`;

/** The character an end reason names, if any. */
export function endReasonCharacter(reason: EndReason | undefined): CharacterId | undefined {
	return reason?.startsWith('character:') ? reason.slice('character:'.length) : undefined;
}

/** A reason other than the usual ends and the Storyteller's call. */
export const isAlternateEnd = (reason: EndReason | undefined): boolean =>
	endReasonCharacter(reason) !== undefined;

/** Reads a saved reason, dropping anything this build doesn't know. */
export function parseEndReason(value: unknown): EndReason | undefined {
	if (value === 'demon-dead' || value === 'two-alive' || value === 'other') return value;
	if (typeof value === 'string' && value.startsWith('character:') && value.length > 10) {
		return value as EndReason;
	}
	return undefined;
}

/**
 * Whether this character's ability can kill the Demon, ending the game: its death cause can
 * fall on a Demon (the Slayer's shot, the Gunslinger's, the Harlot's), and it is not a
 * Minion or Demon, whose killing their own Demon is the Storyteller's call.
 */
export function killsDemon(game: Game, id: CharacterId, characters: CharacterLookup): boolean {
	const type = characters.get(id)?.type;
	if (type === 'minion' || type === 'demon') return false;
	const cause = rulesFor(game, id, characters)?.deathCause;
	if (!cause || !('kind' in cause) || cause.kind !== 'kills') return false;
	const victim = cause.victim;
	return !(victim?.who === 'registers' && victim.as !== 'demon') && victim?.who !== 'self';
}

function reasonOf(game: Game, characters: CharacterLookup, end: GameEnd): EndReason {
	if (end.rule === 'demon-dead') {
		// How the Demon died: executed (or not recorded), or by an ability that kills Demons.
		const causes = end.seats.map((id) => game.seats[id]?.deathCause);
		const killer = causes.find((c) => c !== undefined && killsDemon(game, c, characters));
		if (killer) return characterReason(killer);
		return causes.every((c) => c === undefined || isExecution(game, c, characters))
			? 'demon-dead'
			: 'other';
	}
	if (end.rule === 'two-alive') return end.rule;
	return end.characterId ? characterReason(end.characterId) : 'other';
}

/**
 * The reason the grimoire shows for this winner: a usual end if one gave it, else the first
 * other rule that did, else `other`.
 */
export function detectedEndReason(
	game: Game,
	characters: CharacterLookup,
	winner: Alignment,
	options: GameEndOptions = { dayEnded: true }
): EndReason {
	const ends = gameEnds(game, characters, options).filter((e) => e.winner === winner);
	const end = ends.find((e) => e.rule === 'demon-dead' || e.rule === 'two-alive') ?? ends[0];
	return end ? reasonOf(game, characters, end) : 'other';
}

/**
 * The characters End game offers: those on the script, in a seat, or in play as a rule
 * character (the Fiddler) whose ability can decide the game, plus `extra` (a saved reason).
 * First those `gameEnds` checks (`gameEnd.ends`, and a linked team's: `linkedTeams`), then those whose ability can kill the
 * Demon (`killsDemon`), then those only the Storyteller can judge
 * (`gameEnd.decidedByStoryteller`: a public claim, guess or choice; `gameEnd.joinsWinner`: a
 * player who may win with either team), each in the order found.
 * An inverted winner (the Heretic) is left out: it flips whichever end happened.
 */
export function endCharacters(
	game: Game,
	characters: CharacterLookup,
	extra?: EndReason
): CharacterId[] {
	const present = new Set<CharacterId>(ruleCharacterIds(game));
	for (const entry of game.script.entries) {
		present.add(entry.kind === 'official' ? entry.id : entry.character.id);
	}
	for (const id of game.seating) {
		const c = trueCharacter(game, id, characters);
		if (c) present.add(c);
	}
	const saved = endReasonCharacter(extra);
	if (saved) present.add(saved);
	const linkers = linkedTeams(game, characters).map((t) => t.characterId);
	const rules = (id: CharacterId) => rulesFor(game, id, characters)?.gameEnd;
	const listed = [
		...[...present].filter((id) => (rules(id)?.ends?.length ?? 0) > 0),
		...linkers.filter((id) => (rules(id)?.ends?.length ?? 0) === 0),
		...[...present].filter((id) => !linkers.includes(id) && killsDemon(game, id, characters)),
		...[...present].filter((id) => rules(id)?.decidedByStoryteller || rules(id)?.joinsWinner)
	];
	return saved && !listed.includes(saved) ? [...listed, saved] : listed;
}

/**
 * The players who may win with `winner` although not on that team, if the Storyteller judges
 * their ability met (`gameEnd.joinsWinner`: the Politician most responsible for their own team
 * losing, https://wiki.bloodontheclocktower.com/Politician), even if dead. In seating order.
 * Not those who win with `winner` anyway (`gameEnd.alwaysWinsWith`).
 */
export function joinsWinners(game: Game, characters: CharacterLookup, winner: Alignment): SeatId[] {
	return game.seating.filter((id) => {
		const rules = winRules(game, id, characters);
		return (
			rules?.joinsWinner === true &&
			game.seats[id].alignment !== winner &&
			rules.alwaysWinsWith !== winner
		);
	});
}

/**
 * The players who win on their own as the game stands (`gameEnd.winsAlone`), whichever team
 * won: Ultimate Werewolf's Tanner once dead. In seating order. Asked once the game is over.
 * Not a player who left for a linked team (`linkedTeams`): they win only with that. `winner` is
 * the team that won, for a player who predicted it (`predicts`).
 */
export function ownWinners(game: Game, characters: CharacterLookup, winner?: Alignment): SeatId[] {
	const linked = new Set(linkedTeams(game, characters).flatMap((t) => t.seats));
	return game.seating.filter((seatId) => {
		const characterId = trueCharacter(game, seatId, characters);
		const rule = winRules(game, seatId, characters)?.winsAlone;
		if (!characterId || !rule || linked.has(seatId)) return false;
		const living = aliveNonTravellers(game, characters);
		const others = living.filter((id) => id !== seatId);
		if (rule.player && (rule.player === 'alive') !== aliveForEnd(game, seatId, characters))
			return false;
		if (rule.aliveAtMost !== undefined && living.length > rule.aliveAtMost) return false;
		if (rule.noneAlive) {
			const barred: readonly string[] = rule.noneAlive;
			if (others.some((id) => barred.includes(typeOf(game, id, characters) ?? ''))) return false;
		}
		if (rule.noneWaking && others.some((id) => wakesOtherNights(game, id, characters)))
			return false;
		if (rule.predicts) {
			const named = Object.entries(rule.predicts).filter(([label]) =>
				carrying(game, characterId, label).includes(seatId)
			);
			if (winner === undefined || !named.some(([, team]) => team === winner)) return false;
		}
		if (rule.token && rule.marked) {
			const marked = carrying(game, characterId, rule.token);
			if (rule.marked === 'all-living') return others.every((id) => marked.includes(id));
			// Nobody marked yet: there is no one whose death it waits for.
			return marked.length > 0 && !marked.some((id) => aliveForEnd(game, id, characters));
		}
		return true;
	});
}

/**
 * Whether this player won a game `winner` won: named among `alsoWon`, or on that team, unless
 * their character only ever wins on its own (`gameEnd.winsAlone` without `orWithTeam`).
 */
export function playerWon(
	game: Game,
	characters: CharacterLookup,
	seatId: SeatId,
	winner: Alignment,
	alsoWon: readonly SeatId[] = []
): boolean {
	if (alsoWon.includes(seatId)) return true;
	const team = teamPlayedFor(game, seatId, characters);
	if (team !== alignmentOf(game, seatId)) return team === winner;
	const rules = winRules(game, seatId, characters);
	if (rules?.winsAlone && !rules.winsAlone.orWithTeam) return false;
	return rules?.alwaysWinsWith === winner || team === winner;
}

/** The `gameEnd` rules of the seat's true character. */
function winRules(game: Game, seatId: SeatId, characters: CharacterLookup) {
	const truly = trueCharacter(game, seatId, characters);
	return truly === undefined ? undefined : rulesFor(game, truly, characters)?.gameEnd;
}
