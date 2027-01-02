/** The towns a game is one of (town-groups.ts), as the game's own screens and its room know them. */
import type { GameId } from '#lib/core/model/index.ts';
import type { GameMode } from '#lib/core/modes/index.ts';
import { MAX_GAME_TOWNS } from '#lib/core/sync/room-game-towns.ts';
import { demoTowns } from '#lib/features/showcase/demo-game-ids.ts';
import { findMode } from './custom-modes.svelte.ts';
import { modeOfRecord, readGameMode } from './game-mode-store.ts';
import { saveTownGroup, townGroupOf } from './town-groups.ts';

/** The games of every town beside this one, in order; none for a game with one town. */
export function townsOf(gameId: GameId): readonly GameId[] {
	const games = townGroupOf(gameId)?.gameIds ?? demoTowns();
	return games.length > 1 && games.includes(gameId) ? games : [];
}

/** The mode a game's towns are played in. */
export function townsMode(gameId: GameId): GameMode | undefined {
	const record = readGameMode(gameId);
	return record ? modeOfRecord(record) : findMode(townGroupOf(gameId)?.modeId ?? '');
}

/**
 * The towns one room has together: each with its own players. Where the same players are in every
 * town (Two games at once), the room has one game at a time.
 */
export function townsInOneRoom(gameId: GameId): readonly GameId[] | undefined {
	const games = townsOf(gameId);
	if (!games.length || games.length > MAX_GAME_TOWNS) return undefined;
	return townsMode(gameId)?.setup.towns?.samePlayers ? undefined : games;
}

/** Keeps the towns of a room this device came to run, so they stay together in its saved games. */
export function keepTowns(games: readonly GameId[]): void {
	if (games.length < 2 || townGroupOf(games[0])) return;
	const modeId = readGameMode(games[0])?.modeId ?? '';
	const groupId = `room-${games[0]}`;
	saveTownGroup({ groupId, modeId, gameIds: [...games], createdAt: Date.now() });
}

/** The mode came after its towns did. */
export function keepTownsMode(gameId: GameId, modeId: string): void {
	const group = townGroupOf(gameId);
	if (group && !group.modeId) saveTownGroup({ ...group, modeId });
}
