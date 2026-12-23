import { parsePlayersPhase, type GamePhase } from '#lib/core/rules/game-phase.ts';

/**
 * When a player wrote a note (M168, Trevor 2026-12-23: notes "by day and night"): kept with the
 * note, as a phone has no log of the game to read it from. A note written outside a game, or
 * before this was kept, has no stage.
 */
export interface NoteTime {
	/** Milliseconds since the epoch, for the notes' order. */
	at?: number;
	/** Where the game was up to. */
	stage?: GamePhase;
}

/** The stage of a game a players' phase is in (the room's `now`): Town is part of its day. */
export function stageOf(now: unknown): GamePhase | undefined {
	const phase = parsePlayersPhase(now);
	return phase?.kind === 'town' ? { kind: 'day', number: phase.number } : (phase as GamePhase);
}

/** The time a note written now is kept with. */
export function timeNow(now: unknown): NoteTime {
	const stage = stageOf(now);
	return { at: Date.now(), ...(stage ? { stage } : {}) };
}

/** A stored note's time; anything that isn't one is left out. */
export function readNoteTime(raw: { at?: unknown; stage?: unknown }): NoteTime {
	const stage = stageOf(raw.stage);
	return {
		...(typeof raw.at === 'number' && Number.isFinite(raw.at) ? { at: raw.at } : {}),
		...(stage ? { stage } : {})
	};
}
