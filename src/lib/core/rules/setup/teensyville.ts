/**
 * Teensyville: scripts made for 5 or 6 players, whose sheet has six Townsfolk, two
 * Outsiders, two Minions and two Demons (https://wiki.bloodontheclocktower.com/Teensyville).
 * The deal itself still follows the setup sheet for 5 or 6 players (`distribution.ts`).
 *
 * The related 7+ player rule: Minion info and Demon info are only first-night steps with 7
 * or more players (https://wiki.bloodontheclocktower.com/Glossary, "Minion Info" and
 * "Demon Info"), unless a character such as the Toymaker restores them
 * (https://wiki.bloodontheclocktower.com/Toymaker).
 */
import { rulesOfCharacter } from '#lib/core/data/rules/index.ts';
import type { Character } from '#lib/core/data/types.ts';
import type { TypeCounts } from './distribution.ts';
import { SEATED_TYPES } from '#lib/core/data/types.ts';

export const TEENSYVILLE_SHEET: Readonly<TypeCounts> = {
	townsfolk: 6,
	outsider: 2,
	minion: 2,
	demon: 2
};
const TEENSYVILLE_MAX_PLAYERS = 6;
/** Minion info and Demon info need at least this many players. */
export const EVIL_INFO_MIN_PLAYERS = 7;

/** Counts of a script's dealt characters by type. */
export function sheetCounts(characters: readonly Character[]): TypeCounts {
	const counts: TypeCounts = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
	for (const c of characters) {
		if ((SEATED_TYPES as readonly string[]).includes(c.type)) counts[c.type as keyof TypeCounts]++;
	}
	return counts;
}

/** True when the script has exactly the Teensyville sheet: 6 / 2 / 2 / 2. */
export function isTeensyvilleScript(characters: readonly Character[]): boolean {
	const counts = sheetCounts(characters);
	return SEATED_TYPES.every((t) => counts[t] === TEENSYVILLE_SHEET[t]);
}

/**
 * The most players the script is made for, when it says: 6 for a Teensyville script, else
 * none. Larger counts are greyed out but stay pickable (Trevor, 2026-10-19).
 */
export function scriptMaxPlayers(characters: readonly Character[]): number | undefined {
	return isTeensyvilleScript(characters) ? TEENSYVILLE_MAX_PLAYERS : undefined;
}

/** Advice for playing a script at a player count (never blocks). */
export function teensyvilleWarnings(characters: readonly Character[], players: number): string[] {
	const warnings: string[] = [];
	if (isTeensyvilleScript(characters) && players > TEENSYVILLE_MAX_PLAYERS) {
		warnings.push(
			`This is a Teensyville script, made for 5 or 6 players; with ${players} players there may not be enough characters.`
		);
	}
	return warnings;
}

/**
 * The character in play whose `evilInfo` has `none`, leaving out the Minion info and Demon
 * info steps at any player count (Tor, https://wiki.bloodontheclocktower.com/Tor).
 */
export function evilTeamInfoRemovedBy(inPlay: readonly Character[]): Character | undefined {
	return inPlay.find((c) => rulesOfCharacter(c)?.evilInfo?.none === true);
}

/**
 * The character in play whose own ability gives it the bluffs, at any player count: `evilInfo`
 * with `getsBluffs` (the Summoner, https://wiki.bloodontheclocktower.com/Summoner).
 */
export function getsBluffsItself(inPlay: readonly Character[]): Character | undefined {
	return inPlay.find((c) => rulesOfCharacter(c)?.evilInfo?.getsBluffs === true);
}

/**
 * Whether the first night has the Minion info and Demon info steps: at least `from` players (the
 * game's `teamInfoFrom`, 7 in Blood on the Clocktower), or a character in play whose `evilInfo`
 * has `anyPlayerCount` (the Toymaker: "evil players get normal starting info").
 */
export function hasEvilTeamInfo(
	players: number,
	inPlay: readonly Character[],
	from: number = EVIL_INFO_MIN_PLAYERS
): boolean {
	if (players >= from) return true;
	return inPlay.some((c) => rulesOfCharacter(c)?.evilInfo?.anyPlayerCount === true);
}
