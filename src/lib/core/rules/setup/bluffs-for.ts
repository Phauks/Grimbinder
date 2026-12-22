/**
 * Who is shown the bluffs, so the place they are chosen says so (Trevor, 2026-12-22): the Demon
 * at Demon info, or the character whose own ability gives it them (`evilInfo.getsBluffs`, the
 * Summoner). Nobody is when a character in play leaves the evil info out (`evilInfo.none`, Lil'
 * Monsta), or with too few players for it (7 in Blood on the Clocktower,
 * https://wiki.bloodontheclocktower.com/Glossary), unless one brings it back (the Toymaker).
 */
import type { Character } from '#lib/core/data/types.ts';
import { evilTeamInfoRemovedBy, getsBluffsItself, hasEvilTeamInfo } from './teensyville.ts';

export type BluffsFor =
	/** Shown to this character; none is chosen yet when undefined. */
	| { shown: true; character?: Character }
	/** Shown to nobody: a character in play is why, or there are fewer players than `players`. */
	| { shown: false; because: { character: Character } | { players: number } };

export function bluffsFor(
	inPlay: readonly Character[],
	players: number,
	/** The game's `teamInfoFrom`. */
	from: number
): BluffsFor {
	const own = getsBluffsItself(inPlay);
	if (own) return { shown: true, character: own };
	const removedBy = evilTeamInfoRemovedBy(inPlay);
	if (removedBy) return { shown: false, because: { character: removedBy } };
	if (!hasEvilTeamInfo(players, inPlay, from)) return { shown: false, because: { players: from } };
	return { shown: true, character: inPlay.find((c) => c.type === 'demon') };
}

/**
 * The same for a player who believes they are the Demon (the Lunatic): their made-up evil info
 * needs as many players as the real one.
 */
export function believerBluffsFor(
	believer: Character,
	inPlay: readonly Character[],
	players: number,
	from: number
): BluffsFor {
	return hasEvilTeamInfo(players, inPlay, from)
		? { shown: true, character: believer }
		: { shown: false, because: { players: from } };
}
