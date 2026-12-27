/**
 * What an admin key reads (Trevor, 2026-12-24: "Look, and update feedback"), as the server sends
 * it (worker/admin-keys.ts) and the API page describes it. No room codes, no names, and nothing
 * of who sent a piece of feedback.
 */
import type { GamePhase } from '#lib/core/rules/game-phase.ts';
import type { LedgerGame, LedgerRoom } from '#lib/core/sync/game-ledger.ts';
import type { GameOver } from '#lib/core/sync/room.ts';
import type { AdminStatus } from './admin-status-protocol.ts';
import type { Report } from '#lib/core/protocol/reports/reports-protocol.ts';

/** `GET /api/admin/status`. */
export type KeyedStatus = Pick<AdminStatus, 'calls' | 'copies'>;

export interface KeyedOpenScript {
	name: string;
	official: boolean;
	ruleset?: string;
}

/** An open room without its code, its Storyteller or anyone's name. */
export interface KeyedOpenGame {
	script?: KeyedOpenScript;
	seats?: number;
	seated?: number;
	phones: number;
	storyteller: boolean;
	phase?: GamePhase;
	ended?: Pick<GameOver, 'winner' | 'reason'>;
	games: number;
	opened?: number;
	active: number;
}
/** `GET /api/admin/games`. */
export interface KeyedOpenGames {
	games: KeyedOpenGame[];
}

/** A played game without its room's code. */
export type KeyedLedgerGame = Omit<LedgerGame, 'id' | 'room'>;
export type KeyedLedgerRoom = Omit<LedgerRoom, 'room'>;
/** `GET /api/admin/history`. */
export interface KeyedLedger {
	games: KeyedLedgerGame[];
	rooms: KeyedLedgerRoom[];
}

/** What someone wrote, and where in which version it was. */
export type KeyedReport = Pick<
	Report,
	'id' | 'kind' | 'title' | 'body' | 'page' | 'build' | 'device' | 'status' | 'createdAt'
>;
/** `GET /api/reports`. */
export interface KeyedReports {
	reports: KeyedReport[];
}
