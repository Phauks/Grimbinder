/**
 * The game of Sounds Fishy on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and New game offers the same players again.
 */
import { ALL_KINDS } from '#lib/core/word-games/questions.ts';
import {
	readSoundsFishy,
	startSoundsFishy,
	type SoundsFishySetup
} from '#lib/core/word-games/sounds-fishy.ts';
import { soundsFishyResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

const DEFAULT_SETUP: SoundsFishySetup = { players: [], turns: 1, kind: ALL_KINDS };

function readSetup(raw: unknown): SoundsFishySetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<SoundsFishySetup>;
	return {
		players:
			Array.isArray(s.players) && s.players.every((p) => typeof p === 'string')
				? s.players
				: DEFAULT_SETUP.players,
		turns: typeof s.turns === 'number' ? s.turns : DEFAULT_SETUP.turns,
		kind: typeof s.kind === 'string' ? s.kind : DEFAULT_SETUP.kind
	};
}

export const soundsFishy = new TableStore({
	id: 'sounds-fishy',
	read: readSoundsFishy,
	readSetup,
	start: startSoundsFishy,
	result: soundsFishyResult
});
