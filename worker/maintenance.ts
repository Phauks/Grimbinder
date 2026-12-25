/**
 * Maintenance mode on the server (core/maintenance/maintenance.ts). The plan is one entry in
 * Workers KV, which any place can read quickly and an admin can write by hand in Cloudflare's
 * dashboard when our own page is broken (README, Maintenance). A change takes up to a minute to
 * reach everywhere (developers.cloudflare.com/kv/concepts/how-kv-works/#consistency).
 */
import {
	MAINTENANCE_HEADER,
	MAINTENANCE_KEY,
	maintenanceAt,
	planFrom,
	tellsMaintenance,
	toHeader,
	type Maintenance,
	type MaintenanceRequest
} from '../src/lib/core/maintenance/maintenance.ts';
import { NOTICES_API } from '../src/lib/core/payments/payments-api.ts';
import { NARRATOR_VOICE_PATH } from '../src/lib/core/voice/narrator-voice.ts';
import { getUser } from './account/routes.ts';
import type { AccountEnv } from './account/objects.ts';
import { isAdmin, type AdminsEnv } from './admins.ts';
import { noStore } from './http.ts';
import { liveGameIndex } from './live-games.ts';
import type { RoomEnv } from './room-env.ts';
import { readStored, type MaintenanceEnv } from './room-maintenance.ts';

/**
 * Open to everyone all along: whether the server is there, signing in (or no admin could), the
 * admins' own routes, which check for themselves, and a payment company's word that someone paid.
 */
const ALWAYS_OPEN = [
	'/api/health',
	'/api/auth/',
	'/api/account/second-step/',
	'/api/admin/',
	NOTICES_API
];
/** What a game already going needs. */
const RUNNING_GAMES_USE = ['/api/room/', '/api/transcribe/', NARRATOR_VOICE_PATH];

const under = (paths: readonly string[], pathname: string) =>
	paths.some((path) => pathname.startsWith(path));

async function fromAdmin(
	request: Request,
	env: AccountEnv & AdminsEnv,
	url: URL
): Promise<boolean> {
	try {
		const auth = await getUser(request, env);
		return !!auth && (await isAdmin(env, url, auth));
	} catch (error) {
		// The accounts may be what the maintenance is for.
		console.error('maintenance: account not read', String(error));
		return false;
	}
}

/** The refusal of a request to the closed site; undefined when it may go on. */
export async function closedAnswer(
	request: Request,
	env: AccountEnv & AdminsEnv,
	url: URL,
	{ startsIn, backAt, games }: Maintenance
): Promise<Response | undefined> {
	if (startsIn > 0 || under(ALWAYS_OPEN, url.pathname)) return undefined;
	if (games === 'finish' && under(RUNNING_GAMES_USE, url.pathname)) return undefined;
	if (await fromAdmin(request, env, url)) return undefined;
	const wait = backAt === undefined ? 0 : Math.ceil((backAt - Date.now()) / 1000);
	return Response.json(
		{ error: "We're down for maintenance. Try again later." },
		{ status: 503, headers: { ...noStore, ...(wait > 0 && { 'Retry-After': String(wait) }) } }
	);
}

/** Tells the app what is planned, on an answer that doesn't say already. */
export function tellMaintenance(answer: Response, maintenance: Maintenance | undefined): Response {
	// A socket's answer can't be changed; its room tells it (room.ts).
	if (!maintenance || answer.status === 101 || answer.headers.has(MAINTENANCE_HEADER))
		return answer;
	if (!tellsMaintenance(answer.headers)) return answer;
	const told = new Response(answer.body, answer);
	told.headers.set(MAINTENANCE_HEADER, toHeader(maintenance));
	return told;
}

/** Tells every open room's devices, which may have no other reason to ask the server anything. */
export async function tellRooms(env: RoomEnv, maintenance: Maintenance | undefined): Promise<void> {
	const rooms = await liveGameIndex(env).rooms();
	const told = await Promise.allSettled(
		rooms.map(({ code }) => env.ROOMS.get(env.ROOMS.idFromName(code)).maintenance(maintenance))
	);
	const failed = told.filter(({ status }) => status === 'rejected').length;
	if (failed) console.error(`maintenance: ${failed} of ${rooms.length} rooms not told`);
}

/** Sets the plan an admin asked for, or changes the one there is; undefined where there is no site to close. */
export async function planMaintenance(
	env: MaintenanceEnv,
	request: MaintenanceRequest
): Promise<Maintenance | undefined> {
	if (!env.SITE) return undefined;
	const now = Date.now();
	const plan = planFrom(request, await readStored(env), now);
	await env.SITE.put(MAINTENANCE_KEY, JSON.stringify(plan));
	return maintenanceAt(plan, now);
}

/** Opens the site again; false where there is none to open. */
export async function endMaintenance(env: MaintenanceEnv): Promise<boolean> {
	await env.SITE?.delete(MAINTENANCE_KEY);
	return !!env.SITE;
}
