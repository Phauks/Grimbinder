/**
 * The Spyfall game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was, the clock included, and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { readSpyfall, startSpyfall, type SpyfallSetup } from '#lib/core/word-games/spyfall.ts';
import { spyfallResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

const DEFAULT_SETUP: SpyfallSetup = { players: [], seconds: 480 };

function readSetup(raw: unknown): SpyfallSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<SpyfallSetup>;
	const players =
		Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
			? (s.players as string[])
			: DEFAULT_SETUP.players;
	return { players, seconds: typeof s.seconds === 'number' ? s.seconds : DEFAULT_SETUP.seconds };
}

export const spyfall = new TableStore({
	id: 'spyfall',
	read: readSpyfall,
	readSetup,
	start: startSpyfall,
	result: spyfallResult
});
