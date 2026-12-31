import { readStored, writeStored } from '#lib/ui/stored.ts';

/** The games whose Storyteller was asked here to take questions about them, once for each. */
const KEY = 'grim-games:ruling-invited:v1';

const read = (): string[] => {
	const kept = readStored(KEY);
	return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : [];
};
export const wasInvited = (gameId: string): boolean => read().includes(gameId);
export function noteInvited(gameId: string): void {
	if (!wasInvited(gameId)) writeStored(KEY, [...read(), gameId]);
}
