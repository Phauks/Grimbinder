/**
 * Maintenance mode (M190; Trevor, 2026-12-24: "Add functionality to allow maintenance mode for
 * the website", and he picked a message over the whole screen). An admin closes the site for a
 * while on the Server page. The Worker then refuses what needs the server, and says so on every
 * answer of `/api/` in `MAINTENANCE_HEADER`, which is how an open app hears of it: its pages are
 * static files, and an installed app opens without asking anyone.
 */

/** Where the plan is kept: one key of the site's own KV namespace (worker/maintenance.ts). */
export const MAINTENANCE_KEY = 'maintenance';
/** `Maintenance` as `toHeader` writes it, or `MAINTENANCE_OVER`. Absent when nothing is planned. */
export const MAINTENANCE_HEADER = 'X-Maintenance';
/** Whether an answer tells: one that may be kept for later would tell of maintenance long over. */
export function tellsMaintenance(headers: Headers): boolean {
	const kept = headers.get('Cache-Control');
	return !kept || kept.includes('no-store');
}
/** The site has just been opened again. */
export const MAINTENANCE_OVER = 'over';

/** What becomes of the online games already going: they finish, or they wait until it is over. */
export type RunningGames = 'finish' | 'pause';
export const RUNNING_GAMES: readonly RunningGames[] = ['finish', 'pause'];

/** What an admin set, kept until an admin ends it. Times are milliseconds since the epoch. */
export interface MaintenancePlan {
	/** 0 when it was turned on by hand in Cloudflare, which says no time. */
	startsAt: number;
	/** When the site should be back, for people to read; it opens only when an admin says so. */
	backAt?: number;
	games: RunningGames;
	message?: string;
}

/** The plan as a device is told it. */
export interface Maintenance extends MaintenancePlan {
	/** Milliseconds until it starts by the server's clock, as a device's own may be wrong; 0 once on. */
	startsIn: number;
}

export const MAX_MAINTENANCE_MESSAGE = 300;
/** How long until it starts, unless at a time of its own, and how long it should take, in minutes. */
export const STARTS_IN = [0, 15, 30, 60] as const;
export const TAKES = [15, 30, 45, 60, 120, 240] as const;

/** The furthest ahead it can be scheduled. */
export const MAX_MAINTENANCE_DAYS_AHEAD = 365;
const MAX_AHEAD_MS = MAX_MAINTENANCE_DAYS_AHEAD * 24 * 60 * 60_000;

/** How long before the start people using the app are told. */
export const TELL_APP_MS = 24 * 60 * 60_000;
/** The same in an online game, whose people can do nothing about it sooner. */
export const TELL_GAME_MS = 60 * 60_000;

/** What an admin asks for (act-protocol.ts). */
export interface MaintenanceRequest {
	/**
	 * Minutes until it starts, or when (Trevor, 2026-12-28: "allow scheduling for a certain time");
	 * `keep` is as planned before. Ignored once it is on.
	 */
	starts: (typeof STARTS_IN)[number] | 'keep' | { at: number };
	/** Minutes it should take from its start, or from now once on; null isn't sure, `keep` is as long as said before. */
	takes: (typeof TAKES)[number] | null | 'keep';
	games: RunningGames;
	message: string;
}

const isTime = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0;

function readParts(raw: unknown): MaintenancePlan {
	const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
	const message =
		typeof input.message === 'string' ? input.message.trim().slice(0, MAX_MAINTENANCE_MESSAGE) : '';
	return {
		startsAt: isTime(input.startsAt) ? input.startsAt : 0,
		...(isTime(input.backAt) && { backAt: input.backAt }),
		games: input.games === 'pause' ? 'pause' : 'finish',
		...(message && { message })
	};
}

/**
 * The stored plan. Anything at all written there closes the site, so someone in a hurry can type
 * "on" in Cloudflare's dashboard when our own admin page is what broke.
 */
export function readPlan(text: string | null | undefined): MaintenancePlan | undefined {
	if (!text?.trim()) return undefined;
	try {
		return readParts(JSON.parse(text));
	} catch {
		return readParts(undefined);
	}
}

export const maintenanceAt = (plan: MaintenancePlan, now: number): Maintenance => ({
	...plan,
	startsIn: Math.max(0, plan.startsAt - now)
});

/** Headers hold no letters past Latin ones, and a message may. */
export const toHeader = (maintenance: Maintenance): string =>
	encodeURIComponent(JSON.stringify(maintenance));

/** What a header, or a room's message, says; undefined when nothing is planned or it can't be read. */
export function readMaintenance(raw: unknown): Maintenance | undefined {
	let input = raw;
	if (typeof raw === 'string') {
		if (raw === MAINTENANCE_OVER) return undefined;
		try {
			input = JSON.parse(decodeURIComponent(raw));
		} catch {
			return undefined;
		}
	}
	if (typeof input !== 'object' || input === null) return undefined;
	const { startsIn } = input as Partial<Maintenance>;
	return { ...readParts(input), startsIn: isTime(startsIn) ? startsIn : 0 };
}

/** An admin's request as it was meant, or undefined. */
export function parseMaintenanceRequest(raw: unknown): MaintenanceRequest | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const input = raw as Record<string, unknown>;
	const at = (input.starts as { at?: unknown } | null | undefined)?.at;
	const starts = isTime(at)
		? { at }
		: ([...STARTS_IN, 'keep'] as const).find((each) => each === input.starts);
	const takes = ([...TAKES, null, 'keep'] as const).find((each) => each === input.takes);
	const games = RUNNING_GAMES.find((each) => each === input.games);
	const message = typeof input.message === 'string' ? input.message.trim() : undefined;
	if (starts === undefined || takes === undefined || !games || message === undefined)
		return undefined;
	if (message.length > MAX_MAINTENANCE_MESSAGE) return undefined;
	return { starts, takes, games, message };
}

function startFrom(
	starts: MaintenanceRequest['starts'],
	before: MaintenancePlan | undefined,
	now: number
): number {
	if (before && (starts === 'keep' || before.startsAt <= now)) return before.startsAt;
	if (starts === 'keep') return now;
	if (typeof starts === 'number') return now + starts * 60_000;
	return Math.min(Math.max(starts.at, now), now + MAX_AHEAD_MS);
}

/** The plan an admin's request makes, changing `before` when one is set already. */
export function planFrom(
	{ starts, takes, games, message }: MaintenanceRequest,
	before: MaintenancePlan | undefined,
	now: number
): MaintenancePlan {
	const startsAt = startFrom(starts, before, now);
	const backAt =
		takes === 'keep'
			? before?.backAt && before.backAt + startsAt - before.startsAt
			: takes === null
				? undefined
				: Math.max(startsAt, now) + takes * 60_000;
	return {
		startsAt,
		...(backAt !== undefined && { backAt }),
		games,
		...(message && { message })
	};
}
