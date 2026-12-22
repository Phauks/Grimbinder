/**
 * The game mode a game was started in, the game modes stacked on it and the Storyteller's own
 * restrictions, kept on this device beside the game (like seat layouts, device-notes.ts). The
 * key carries a version; anything unreadable reads as a standard game. The special rules are the
 * game's own (`Game.rules`, M103 step 2c), so every device and the engine read them.
 *
 * The game modes stacked on the first are kept whole, so a custom one deleted later still plays
 * in the game that used it. The first custom game mode is kept whole too
 * (Trevor, 2026-12-17, from Tabletop Simulator: a game in progress never changes version), so
 * downloading a newer version of it, or deleting it, leaves a game that started with it as it was.
 */
import type { GameId } from '#lib/core/model/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	anyGames,
	gameModeById,
	JINXED_PAIRS,
	STANDARD,
	type GameMode,
	type JinxedPairs,
	type StorytellerRestrictions
} from '#lib/core/modes/index.ts';
import { readGameModeFile, stampRevision } from '#lib/core/modes/kept-files.ts';
import { findMode } from './custom-modes.svelte.ts';

export interface GameModeRecord {
	/** The first game mode picked (Standard when none): campaigns and towns are its. */
	modeId: string;
	/** The custom mode itself, as it was when the game started; left out for a built-in mode. */
	mode?: GameMode;
	/** The game modes stacked on the first, in the order chosen (Trevor, 2026-12-17: they stack). */
	stacked: GameMode[];
	restrictions: StorytellerRestrictions;
	/** Role Recycling for a draft (Sushi Buffet): unchosen characters go back in the pool. The
	 * Storyteller's choice on New game; left out, the mode's own setting. */
	roleRecycling?: boolean;
	/** Jinxed pairs for a draft: blocked, less likely or allowed. Left out, allowed. */
	jinxedPairs?: JinxedPairs;
	/** Ivory draft for a draft: at most one character that makes an extra evil player. */
	ivoryDraft?: boolean;
	/** Marionette for a draft: a Minion seat is kept for a hidden Marionette next to the Demon. */
	marionette?: boolean;
	/** Don't mix types for a draft: each offer is of one character type. Left out, the mode's. */
	oneTypePerOffer?: boolean;
	/** Deal needed characters for a draft (a Choirboy's King). Left out, on. */
	dealsRequired?: boolean;
}

// v4: the special rules moved into the game (M103 step 2c, 2026-12-19).
const KEY = (gameId: GameId) => `grim-games:game-mode:v4:${gameId}`;

/** A kept game mode stacked on the first. */
function stackedOf(value: unknown): GameMode[] {
	const mode = readGameModeFile(value, undefined, anyGames);
	return mode.ok ? [mode.mode] : [];
}

const ids = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

function restrictionsOf(value: unknown): StorytellerRestrictions {
	const r = (value ?? {}) as Partial<StorytellerRestrictions>;
	return { banned: ids(r.banned), allowed: ids(r.allowed) };
}

const recycling = (r: {
	roleRecycling?: unknown;
	jinxedPairs?: unknown;
	ivoryDraft?: unknown;
	marionette?: unknown;
	oneTypePerOffer?: unknown;
	dealsRequired?: unknown;
}) => ({
	...(typeof r.dealsRequired === 'boolean' ? { dealsRequired: r.dealsRequired } : {}),
	...(typeof r.oneTypePerOffer === 'boolean' ? { oneTypePerOffer: r.oneTypePerOffer } : {}),
	...(typeof r.roleRecycling === 'boolean' ? { roleRecycling: r.roleRecycling } : {}),
	...(typeof r.ivoryDraft === 'boolean' ? { ivoryDraft: r.ivoryDraft } : {}),
	...(typeof r.marionette === 'boolean' ? { marionette: r.marionette } : {}),
	...((JINXED_PAIRS as readonly unknown[]).includes(r.jinxedPairs)
		? { jinxedPairs: r.jinxedPairs as JinxedPairs }
		: {})
});

export function readGameMode(gameId: GameId): GameModeRecord | undefined {
	const raw = readStored(KEY(gameId));
	if (raw && typeof raw === 'object') {
		const r = raw as Record<string, unknown>;
		if (typeof r.modeId !== 'string') return undefined;
		const stacked = Array.isArray(r.stacked) ? r.stacked.flatMap(stackedOf) : [];
		const kept = r.mode === undefined ? undefined : readGameModeFile(r.mode, undefined, anyGames);
		return {
			modeId: r.modeId,
			...(kept?.ok && kept.mode.id === r.modeId ? { mode: kept.mode } : {}),
			stacked,
			restrictions: restrictionsOf(r.restrictions),
			...recycling(r)
		};
	}
	return undefined;
}

export function writeGameMode(gameId: GameId, record: GameModeRecord): void {
	// A custom mode is kept whole, as the game starts with it, and every file carries the
	// revision it was written in, so a later build upgrades it as it reads.
	const custom = gameModeById(record.modeId) ? undefined : (record.mode ?? findMode(record.modeId));
	const stacked = record.stacked.map(stampRevision);
	// Storage full or blocked: the game itself is saved; only the mode label is lost.
	writeStored(KEY(gameId), {
		...record,
		stacked,
		...(custom ? { mode: stampRevision(custom) } : {})
	});
}

/** The mode a game is played in: its kept custom mode, a built-in one, or the standard game. */
export function modeOfRecord(record: GameModeRecord | undefined): GameMode {
	if (!record) return STANDARD;
	return record.mode ?? findMode(record.modeId) ?? STANDARD;
}
