/**
 * How far each game has got, as this device keeps it outside the game's event log: when it and
 * its nights began, where the Storyteller is in the night, and how it ended. Apart from the board's
 * own notes (`device-notes.ts`), so Home and Join game list games without the board's code.
 * Anything unreadable is ignored.
 */
import { isAlignmentId, type Alignment } from '#lib/core/data/types.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import { parseEndReason, type EndReason } from '#lib/core/rules/game-end/saved-end-reason.ts';
import { savedGameChanges } from '#lib/features/game/saved-game-changes.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const isTime = (at: unknown): at is number =>
	typeof at === 'number' && Number.isFinite(at) && at > 0;

const START_KEY = (gameId: GameId) => `grim-games:game-start:v1:${gameId}`;

/**
 * When the game's first night began on this device (Trevor, 2026-10-23), for the game's
 * length on the board; with `endedGames` it gives the final length. Set once, by Start game.
 */
export const gameStarts = {
	read(gameId: GameId): number | undefined {
		const at = readStored(START_KEY(gameId));
		return isTime(at) ? at : undefined;
	},
	/** Records now as the start, unless the game already has one. */
	start(gameId: GameId, now = Date.now()): void {
		if (gameStarts.read(gameId) !== undefined) return;
		// Storage blocked: the length shows only while this page stays open.
		writeStored(START_KEY(gameId), now);
	}
};

const NIGHT_STARTS_KEY = (gameId: GameId) => `grim-games:night-starts:v1:${gameId}`;

function parseNightStarts(raw: object): Record<number, number> {
	return Object.fromEntries(
		Object.entries(raw).filter(([night, at]) => Number(night) > 1 && isTime(at))
	);
}

/**
 * When each night after the first began on this device, by its number (Night 2 on), for
 * History's stages (Trevor, 2026-11-19); Night 1 begins at `gameStarts`. Set once per night.
 */
export const nightStarts = {
	read(gameId: GameId): Record<number, number> {
		const raw = readStored(NIGHT_STARTS_KEY(gameId));
		return raw && typeof raw === 'object' ? parseNightStarts(raw) : {};
	},
	/** Records now as night `night`'s start, unless it has one. */
	start(gameId: GameId, night: number, now = Date.now()): void {
		const starts = nightStarts.read(gameId);
		if (night < 2 || starts[night] !== undefined) return;
		// Storage blocked: History shows that night within its day.
		writeStored(NIGHT_STARTS_KEY(gameId), { ...starts, [night]: now });
	}
};

/** When this device saw the game start (Night 1) and each later night begin, by number. */
export interface StageStarts {
	game?: number;
	nights: Record<number, number>;
}

/** Both of a game's stage times, as they go with its grimoire to another device. */
export const stageStarts = {
	read(gameId: GameId): StageStarts {
		const game = gameStarts.read(gameId);
		return { ...(game === undefined ? {} : { game }), nights: nightStarts.read(gameId) };
	},
	/** Keeps the times a grimoire brought; one this device already has stays. */
	keep(gameId: GameId, starts: StageStarts): void {
		if (starts.game !== undefined) gameStarts.start(gameId, starts.game);
		for (const [night, at] of Object.entries(starts.nights))
			nightStarts.start(gameId, Number(night), at);
	}
};

/** Stage times as sent with a grimoire; anything that isn't one is left out. */
export function parseStageStarts(raw: unknown): StageStarts {
	const { game, nights } = (raw ?? {}) as { game?: unknown; nights?: unknown };
	return {
		...(isTime(game) ? { game } : {}),
		nights: nights && typeof nights === 'object' ? parseNightStarts(nights) : {}
	};
}

const NIGHT_KEY = (gameId: GameId) => `grim-games:night:v1:${gameId}`;

/**
 * Where the Storyteller is in the night on this device, so a reload or an app update opens
 * it again (Trevor, 2026-10-16): the steps ticked off, and which night order view was open.
 */
export interface NightView {
	/** Ticked steps (`<day>:<night>:<step id>`). */
	done: string[];
	/** The night being run, by the number of days before it (it ends when Dawn is ticked). */
	day?: number;
	/** The night order sheet was open. */
	sheet?: boolean;
	/** The walk-through under the board: which night and which step. */
	walk?: { night: 'first' | 'other'; index: number };
	/** The step dialog: which night and which step. */
	guided?: { night: 'first' | 'other'; stepId: string };
}

/**
 * Tonight's night has begun on this device: a step of it is ticked and no new day has started
 * since. The board and the saved games list both read it (gamePhase). For an ended game Dusk
 * alone does not count: a game that ends at an Execution ends on that day (Trevor,
 * 2026-10-24), though the Execution ticked Dusk before End game was asked.
 */
export function nightUnderway(
	view: { done: readonly string[]; day?: number },
	days: number,
	ended = false
): boolean {
	return (
		(view.day ?? days) === days &&
		view.done.some((key) => key.startsWith(`${days}:`) && !(ended && key.endsWith(':dusk')))
	);
}

const isNight = (v: unknown): v is 'first' | 'other' => v === 'first' || v === 'other';

function parseNightView(raw: unknown): NightView {
	const view: NightView = { done: [] };
	if (typeof raw !== 'object' || raw === null) return view;
	const r = raw as Record<string, unknown>;
	if (Array.isArray(r.done)) view.done = r.done.filter((v): v is string => typeof v === 'string');
	if (r.sheet === true) view.sheet = true;
	if (Number.isInteger(r.day) && (r.day as number) >= 0) view.day = r.day as number;
	const walk = r.walk as Record<string, unknown> | undefined;
	if (walk && isNight(walk.night) && Number.isInteger(walk.index) && (walk.index as number) >= 0)
		view.walk = { night: walk.night, index: walk.index as number };
	const guided = r.guided as Record<string, unknown> | undefined;
	if (guided && isNight(guided.night) && typeof guided.stepId === 'string')
		view.guided = { night: guided.night, stepId: guided.stepId };
	return view;
}

export const nightViews = {
	read(gameId: GameId): NightView {
		return parseNightView(readStored(NIGHT_KEY(gameId)));
	},
	write(gameId: GameId, view: NightView): void {
		const empty = view.done.length === 0 && !view.sheet && !view.walk && !view.guided;
		// Storage full or blocked: the night lasts until the page is closed.
		writeStored(NIGHT_KEY(gameId), empty ? undefined : view);
	}
};

const ENDED_KEY = 'grim-games:ended-games:v1';

/**
 * A game the Storyteller ended (Trevor, 2026-10-16), which team won if recorded, and how
 * (Trevor, 2026-10-18; absent for games ended before End game asked).
 */
export interface EndedGame {
	endedAt: number;
	winner?: Alignment;
	reason?: EndReason;
	/**
	 * Players on the other team who won too, the Storyteller's call (the Politician winning with
	 * evil, Trevor, 2026-11-03).
	 */
	alsoWon?: SeatId[];
}

/** An ended game as stored or synced, or undefined when it isn't one. */
export function parseEndedGame(raw: unknown): EndedGame | undefined {
	const e = raw as Record<string, unknown> | null | undefined;
	if (!e || typeof e.endedAt !== 'number') return undefined;
	const ended: EndedGame = { endedAt: e.endedAt };
	if (!isAlignmentId(e.winner)) return ended;
	ended.winner = e.winner;
	const reason = parseEndReason(e.reason);
	if (reason) ended.reason = reason;
	const also = Array.isArray(e.alsoWon)
		? e.alsoWon.filter((x): x is SeatId => typeof x === 'string')
		: [];
	if (also.length > 0) ended.alsoWon = also;
	return ended;
}

function readEnded(): Record<string, EndedGame> {
	const raw = readStored(ENDED_KEY);
	if (!raw || typeof raw !== 'object') return {};
	const out: Record<string, EndedGame> = {};
	for (const [id, v] of Object.entries(raw)) {
		const ended = parseEndedGame(v);
		if (ended) out[id] = ended;
	}
	return out;
}

function writeEnded(all: Record<string, EndedGame>): void {
	// Storage blocked: the game stays in the active list.
	writeStored(ENDED_KEY, all);
}

/**
 * Ended games: moved out of Continue and Resume into History on this device. The game
 * itself stays saved, so reopening it puts it back.
 */
export const endedGames = {
	read: readEnded,
	end(
		gameId: GameId,
		winner?: Alignment,
		reason?: EndReason,
		alsoWon: readonly SeatId[] = []
	): void {
		writeEnded({
			...readEnded(),
			[gameId]: {
				endedAt: Date.now(),
				...(winner ? { winner } : {}),
				...(winner && reason ? { reason } : {}),
				...(winner && alsoWon.length > 0 ? { alsoWon: [...alsoWon] } : {})
			}
		});
		savedGameChanges.changed(gameId);
	},
	reopen(gameId: GameId): void {
		const all = readEnded();
		if (!(gameId in all)) return;
		delete all[gameId];
		writeEnded(all);
		savedGameChanges.changed(gameId);
	},
	/** Puts the game's ending here as the account has it, or none. */
	set(gameId: GameId, ended: EndedGame | undefined): void {
		const all = readEnded();
		delete all[gameId];
		writeEnded(ended ? { ...all, [gameId]: ended } : all);
	}
};
