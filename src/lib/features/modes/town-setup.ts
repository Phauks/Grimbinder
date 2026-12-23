/**
 * One setup for every town of a mode game (Trevor, 2026-10-18: "build bag 1, ... build bag 2,
 * ... then build from there", without going back to the home page in between). Two Towns
 * and a Boomdandy and Two games at once share it: New game opens town 1's setup, building a
 * town's bag opens the next town's setup, and the last bag opens a review of both towns'
 * characters, then the draw (one token for both games when the same players play both).
 * Players type their names when they draw.
 */
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { GameData } from '#lib/core/data/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { inPlayFor, STANDARD, type GameMode } from '#lib/core/modes/index.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { findMode } from './custom-modes.svelte.ts';
import { seedInPlay } from './in-play.ts';
import { townGroupOf, type TownGroup } from './town-groups.ts';

/** Town `index`'s setup, with the characters the mode always has in that town put in first. */
export function townSetupHref(group: TownGroup, index: number, players: number): ResolvedPathname {
	const gameId = group.gameIds[index];
	seedInPlay(gameId, players, inPlayFor(findMode(group.modeId) ?? STANDARD, index));
	return resolve('/game/[gameId]/setup', { gameId });
}

/**
 * Where a town's setup goes once its bag is built: the next town's setup, then the draw.
 * Undefined for a game that isn't a town, whose setup opens its own draw. `seed` runs once
 * the next setup is open: seeding before would be undone as the last setup closes.
 */
export async function afterTownBag(
	gameId: GameId,
	data: Pick<GameData, 'characters'>
): Promise<{ href: ResolvedPathname; seed?: () => void } | undefined> {
	const group = townGroupOf(gameId);
	if (!group) return undefined;
	const index = group.gameIds.indexOf(gameId);
	const nextId = group.gameIds[index + 1];
	const next = nextId ? await OpenGame.open(data, nextId) : undefined;
	if (next) {
		const mode = findMode(group.modeId) ?? STANDARD;
		const players = next.game.seating.length;
		return {
			href: resolve('/game/[gameId]/setup', { gameId: nextId }),
			seed: () => seedInPlay(nextId, players, inPlayFor(mode, index + 1))
		};
	}
	// Every bag is built: both towns' characters are reviewed before the draw.
	return { href: resolve('/towns/[groupId]/review', { groupId: group.groupId }) };
}

/**
 * What the start flow has around a town's setup: the town before it, which Back opens, and the
 * name of what follows its bag, the next town or the review. None for a game that isn't a town.
 */
export function townsAround(
	gameId: GameId
): { before?: { label: string; href: ResolvedPathname }; after: string } | undefined {
	const group = townGroupOf(gameId);
	if (!group) return undefined;
	const index = group.gameIds.indexOf(gameId);
	const after = group.gameIds[index + 1]
		? t('modes.towns.town', { number: index + 2 })
		: t('modes.towns.reviewTitle');
	return index > 0 ? { before: townStep(group, index - 1), after } : { after };
}

/** A town's setup as a step to go back to. */
export function townStep(
	group: TownGroup,
	index: number
): { label: string; href: ResolvedPathname } {
	return {
		label: t('modes.towns.town', { number: index + 1 }),
		href: resolve('/game/[gameId]/setup', { gameId: group.gameIds[index] })
	};
}

/** The draw once the bags are reviewed: one token for both games when the players are the same. */
export function townDrawHref(group: TownGroup, mode: GameMode | undefined): ResolvedPathname {
	if (mode?.setup.towns?.samePlayers)
		return resolve('/towns/[groupId]/draw', { groupId: group.groupId });
	return resolve('/game/[gameId]/draw', { gameId: group.gameIds[0] });
}
