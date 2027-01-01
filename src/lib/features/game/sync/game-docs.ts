/**
 * One saved game as an account document (Trevor, 2026-12-18: "account sync should sync
 * everything"): the game's whole log with everything this device keeps beside it, so another
 * device opens it at the same place, night step, settings and ending included. The parts are
 * packed small (`packJson`), as a long game's log is several hundred KB of JSON.
 */
import { packJson, unpackJson } from '#lib/core/codes/deflate.ts';
import { readSavedGame, withGameId, type SavedGame } from '#lib/core/engine/persistence.ts';
import type { GameId } from '#lib/core/model/types.ts';
import { textHash } from '#lib/core/text/hash.ts';
import type { EndedGame } from '#lib/features/board/game-progress.ts';

/** Raised when the body's shape changes; another format is left alone, never converted. */
const FORMAT = 1;
/** A game's JSON at most, unpacked. */
const MAX_GAME_BYTES = 20_000_000;

/**
 * What the Storyteller's device keeps beside one game: its storage key (`besideKey`) without the
 * app's prefix and the game's id. `scripts/stored-keys.test.ts` checks it against the keys marked `game`.
 */
export const KEPT_BESIDE = [
	'bank-copies:v1:',
	'game-end-dismissed:v1:',
	'game-mode:v4:',
	'game-room:v1:',
	'game-settings:v1:',
	'game-start:v1:',
	'mode-deal:v1:',
	'mode-extras:v1:',
	'mode-in-play:v1:',
	'night:v1:',
	'night-starts:v1:',
	'reminder-copies:v1:',
	'reminder-spots:v1:',
	'seat-layout:v1:',
	'slow-room:v1:',
	'specters-ability:v1:',
	'spectator-guesses:v1:'
] as const;

/** Where one part of a game is stored. */
export const besideKey = (part: string, gameId: GameId) => `grim-games:${part}${gameId}`;

/** A saved game with what the device keeps about it. */
export interface DeviceGame {
	saved: SavedGame;
	/** What is stored beside the game, as stored, by `KEPT_BESIDE` part. */
	beside: Record<string, string>;
	ended?: EndedGame;
	/** The game's result as shared with its room, and its shared recap, with their delete keys. */
	result?: unknown;
	recap?: unknown;
}

export interface GameBody {
	format: typeof FORMAT;
	/** `signature` of the game inside, to tell versions apart without unpacking them. */
	sig: string;
	/** The game, packed. */
	data: string;
}

/** Tells two versions of a game apart: the same text for the same game and the same things beside it. */
export function signature({ saved, beside, ended, result, recap }: DeviceGame): string {
	const kept = Object.entries(beside).sort(([a], [b]) => (a < b ? -1 : 1));
	const rest = textHash(JSON.stringify([kept, ended ?? null, result ?? null, recap ?? null]));
	return `${saved.savedAt}-${saved.log.cursor}-${saved.log.entries.length}-${rest}`;
}

export async function toBody(game: DeviceGame): Promise<GameBody> {
	return { format: FORMAT, sig: signature(game), data: await packJson(game, MAX_GAME_BYTES) };
}

/** The version a body holds, or undefined when it isn't a game of this format. */
export function bodySignature(body: unknown): string | undefined {
	const { format, sig } = (body ?? {}) as Partial<GameBody>;
	return format === FORMAT && typeof sig === 'string' ? sig : undefined;
}

/**
 * The game in a body, under `gameId`: a version kept beside another device's has a new id, and
 * the game inside takes it. Undefined when this build can't read it.
 */
export async function fromBody(body: unknown, gameId: GameId): Promise<DeviceGame | undefined> {
	if (bodySignature(body) === undefined) return undefined;
	const { data } = body as Partial<GameBody>;
	if (typeof data !== 'string') return undefined;
	try {
		const raw = (await unpackJson(data, MAX_GAME_BYTES)) as Partial<DeviceGame> | null;
		const saved = readSavedGame(raw?.saved);
		const beside = Object.entries(raw?.beside ?? {}).filter(
			([part, text]) =>
				(KEPT_BESIDE as readonly string[]).includes(part) && typeof text === 'string'
		);
		return {
			saved: saved.gameId === gameId ? saved : withGameId(saved, gameId),
			beside: Object.fromEntries(beside),
			...(raw?.ended ? { ended: raw.ended } : {}),
			...(raw?.result ? { result: raw.result } : {}),
			...(raw?.recap ? { recap: raw.recap } : {})
		};
	} catch {
		// Another build's saved game, or a damaged body: the account keeps it as it is.
		return undefined;
	}
}
