/**
 * The maintenance plan as it is stored, and what a room does about it. Apart from maintenance.ts,
 * whose routes need the rooms.
 */
import {
	MAINTENANCE_KEY,
	maintenanceAt,
	readPlan,
	type Maintenance,
	type MaintenancePlan
} from '../src/lib/core/maintenance/maintenance.ts';
import { closeSocket, send } from './room-sockets.ts';

export interface MaintenanceEnv {
	/** Production only: a test build is where a fix is tried while the site is closed. */
	SITE?: KVNamespace;
}

/** The least KV allows (developers.cloudflare.com/kv/api/read-key-value-pairs/#cachettl-parameter). */
const CACHE_SECONDS = 30;

export async function readStored(env: MaintenanceEnv): Promise<MaintenancePlan | undefined> {
	try {
		return readPlan(await env.SITE?.get(MAINTENANCE_KEY, { cacheTtl: CACHE_SECONDS }));
	} catch (error) {
		// Not being able to tell never closes the site.
		console.error('maintenance: not read', String(error));
		return undefined;
	}
}

/** What is planned or on now. */
export async function currentMaintenance(env: MaintenanceEnv): Promise<Maintenance | undefined> {
	const plan = await readStored(env);
	return plan && maintenanceAt(plan, Date.now());
}

/** How a room closes a device's socket while games wait; the device tries again by itself. */
export const PAUSED = [4503, 'Down for maintenance'] as const;

/** When games began to wait; undefined while they don't. */
let pausedAt: number | undefined;
let readAt = 0;
const note = (maintenance: Maintenance | undefined): void => {
	const waiting = maintenance?.games === 'pause' && maintenance.startsIn === 0;
	pausedAt = waiting ? maintenance.startsAt : undefined;
	readAt = Date.now();
};

const TAG_PREFIX = 'opened:';
/** The socket's tag that says when it opened. */
export const openedTag = (): string => `${TAG_PREFIX}${Date.now()}`;
const openedAt = (ctx: DurableObjectState, ws: WebSocket): number =>
	Number(
		ctx
			.getTags(ws)
			.find((tag) => tag.startsWith(TAG_PREFIX))
			?.slice(TAG_PREFIX.length) ?? 0
	);

/**
 * Whether the game on `ws` waits now. A socket opened since is an admin's trying the site out: the
 * Worker lets nobody else in (maintenance.ts). Rooms ask for each message, so the plan is read
 * again only every `CACHE_SECONDS`, behind the message that asked.
 */
export function gamePaused(env: MaintenanceEnv, ctx: DurableObjectState, ws: WebSocket): boolean {
	if (env.SITE && Date.now() - readAt > CACHE_SECONDS * 1000) {
		readAt = Date.now();
		ctx.waitUntil(currentMaintenance(env).then(note));
	}
	return pausedAt !== undefined && openedAt(ctx, ws) < pausedAt;
}

/** Tells a room's devices what is planned now, and closes their sockets when its game waits. */
export function tellRoom(ctx: DurableObjectState, maintenance: Maintenance | undefined): void {
	note(maintenance);
	for (const ws of ctx.getWebSockets()) {
		send(ws, { type: 'maintenance', maintenance: maintenance ?? null });
		if (pausedAt !== undefined) closeSocket(ws, ...PAUSED);
	}
}
