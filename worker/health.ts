/**
 * Whether each part of the server works, for the public status page (core/status/health.ts). Each
 * answer comes from the thing itself, asked the smallest question it has: nothing is written and
 * nothing about anyone is read.
 */
import { HEALTH_API, healthPath, type HealthPart } from '../src/lib/core/status/health.ts';
import { directoryStub, type AccountEnv } from './account/objects.ts';
import { noStore } from './http.ts';
import { sfuOf, type RealtimeEnv } from './realtime-sfu.ts';
import type { RoomEnv } from './room-env.ts';
import { workshop, type WorkshopEnv } from './workshop-api.ts';

type HealthEnv = AccountEnv & WorkshopEnv & RealtimeEnv & Pick<RoomEnv, 'ROOMS'>;

/** No room or account can have this name. The Load tab counts the checks by it (load.ts). */
export const NOBODY = 'health check';

const CHECKS: Record<HealthPart, (env: HealthEnv) => Promise<unknown>> = {
	accounts: (env) =>
		Promise.all([directoryStub(env)?.credit(NOBODY), workshop(env)?.opens(NOBODY, {})]),
	rooms: (env) => env.ROOMS.get(env.ROOMS.idFromName(NOBODY)).answers(),
	// A session nobody connects to carries nothing, so it costs nothing.
	calls: async (env) => sfuOf(env)?.newSession()
};

/** A part that worked is not asked again this soon, so nobody can wear it out by asking. */
const FRESH_MS = 20_000;
const workedAt = new Map<HealthPart, number>();

export async function handleHealth(
	request: Request,
	env: HealthEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname === HEALTH_API) return Response.json({ ok: true }, { headers: noStore });
	const part = (Object.keys(CHECKS) as HealthPart[]).find(
		(each) => healthPath(each) === url.pathname
	);
	if (!part) return undefined;
	if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
	if (Date.now() - (workedAt.get(part) ?? 0) > FRESH_MS) {
		try {
			await CHECKS[part](env);
			workedAt.set(part, Date.now());
		} catch (error) {
			workedAt.delete(part);
			console.error(`health: ${part}`, String(error));
			return Response.json({ ok: false }, { status: 503, headers: noStore });
		}
	}
	return Response.json({ ok: true }, { headers: noStore });
}
