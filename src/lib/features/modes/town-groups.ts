/**
 * Games played as towns of one mode game (Two Towns and a Boomdandy, Two games at once):
 * each town is an ordinary saved game, and this record, kept on the device and in the
 * signed-in account (history/records-sync.svelte.ts), ties them together. Versioned key; anything unreadable is dropped.
 */
import type { GameId } from '#lib/core/model/index.ts';
import { StoredList } from '#lib/ui/stored-list.ts';

export interface TownGroup {
	groupId: string;
	modeId: string;
	/** One game per town, in town order. */
	gameIds: GameId[];
	createdAt: number;
}

const KEY = 'grim-games:town-groups:v1';

/** A set of towns as stored or synced. */
export function isTownGroup(raw: unknown): raw is TownGroup {
	if (typeof raw !== 'object' || raw === null) return false;
	const g = raw as Partial<TownGroup>;
	return (
		typeof g.groupId === 'string' &&
		typeof g.modeId === 'string' &&
		Array.isArray(g.gameIds) &&
		g.gameIds.every((id: unknown) => typeof id === 'string')
	);
}

export const townGroupList = new StoredList(KEY, isTownGroup);
const readAll = () => townGroupList.read();

export function saveTownGroup(group: TownGroup): void {
	// Storage blocked: each town is still a saved game of its own.
	const others = readAll().filter((g) => g.groupId !== group.groupId);
	townGroupList.write([...others, group]);
}

/** Forgets a set of towns dropped before any of them began. */
export function forgetTownGroup(groupId: string): void {
	townGroupList.write(readAll().filter((g) => g.groupId !== groupId));
}

export function townGroup(groupId: string): TownGroup | undefined {
	return readAll().find((g) => g.groupId === groupId);
}

/** The group a game is a town of, for a link back from its board. */
export function townGroupOf(gameId: GameId): TownGroup | undefined {
	return readAll().find((g) => g.gameIds.includes(gameId));
}
