/**
 * The room's Pro (core/sync/room-pro.ts): who with a plan is playing, asked of their accounts,
 * and what happens when the game gains or loses it. The account whose plan it is stays here: no
 * message carries it, as with every account in a room (room-accounts.ts).
 */
import { linesFor, type Lines } from '../src/lib/core/sync/call-upload.ts';
import { followPaying, hasPro, type RoomPro } from '../src/lib/core/sync/room-pro.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { userStub, type AccountEnv } from './account/objects.ts';
import { hasPlan, type PaymentEnv } from './payments/providers.ts';
import { callReach } from './call-host.ts';
import { socketAccount } from './room-accounts.ts';
import type { Attachment } from './room-sockets.ts';
import { rosterOf } from './room-voice-roster.ts';

const PRO_KEY = 'pro';
/** The room's address, which the payments of a local test server depend on (room-transcribe.ts). */
const ORIGIN_KEY = 'origin';
/** How long an account's answer is good for, so a busy room doesn't ask at every message. */
const ASK_AGAIN_MS = 5 * 60 * 1000;

export interface ProHost {
	ctx: DurableObjectState;
	env: AccountEnv & PaymentEnv;
}

/** The room's own address. */
export const roomUrl = async (ctx: DurableObjectState): Promise<URL> =>
	new URL((await ctx.storage.get<string>(ORIGIN_KEY)) ?? 'https://room');

/** Whether `account` has Pro now, paid for or given. */
export type Pays = (account: string) => Promise<boolean>;

/** The account whose plan the game has now; undefined without Pro. Never sent to a device. */
export async function proPayer(ctx: DurableObjectState): Promise<string | undefined> {
	const pro = await ctx.storage.get<RoomPro>(PRO_KEY);
	return hasPro(pro, Date.now()) ? pro?.payer : undefined;
}

/**
 * The most lines a face shown big has in a call of `people`: 720 with Pro. On someone's own
 * computer, where it costs us nothing, what its upload carries, or 720 when that isn't known.
 */
export async function largestPicture(ctx: DurableObjectState, people: number): Promise<Lines> {
	const computer = callReach(ctx);
	if (!computer) return (await proPayer(ctx)) !== undefined ? 720 : 480;
	return computer.up ? linesFor(computer.up, people, computer.near) : 720;
}

/**
 * The accounts playing now, the Storyteller's first: a phone that is connected, and tells the
 * game or has a seat in it. A spectator isn't playing.
 */
export function playingAccounts(
	ctx: DurableObjectState,
	room: RoomState,
	going?: WebSocket
): string[] {
	const seated = new Set(rosterOf(room).flatMap((m) => (m.seated ? [m.memberId] : [])));
	const [storytellers, players]: [string[], string[]] = [[], []];
	for (const ws of ctx.getWebSockets()) {
		if (ws === going || ws.readyState !== WebSocket.OPEN) continue;
		const who = ws.deserializeAttachment() as Attachment | null;
		const account = socketAccount(ctx, ws);
		if (!account) continue;
		if (who?.role === 'host') storytellers.push(account);
		else if (who?.role === 'player' && seated.has(who.memberId)) players.push(account);
	}
	return [...new Set([...storytellers, ...players])];
}

/** One look at a time per room, each at who is there when it runs. */
const looks = new WeakMap<DurableObjectState, Promise<void>>();
const answers = new WeakMap<DurableObjectState, Map<string, { pays: boolean; at: number }>>();
const timers = new WeakMap<DurableObjectState, ReturnType<typeof setTimeout>>();

async function asked(ctx: DurableObjectState, account: string, pays: Pays): Promise<boolean> {
	const known = answers.get(ctx) ?? new Map<string, { pays: boolean; at: number }>();
	answers.set(ctx, known);
	const before = known.get(account);
	const now = Date.now();
	if (before && now - before.at < ASK_AGAIN_MS) return before.pays;
	try {
		const answer = await pays(account);
		known.set(account, { pays: answer, at: now });
		return answer;
	} catch (error) {
		// Its account didn't answer: as it was, and asked again next time.
		console.error('room pro', String(error));
		return before?.pays ?? false;
	}
}

/**
 * Brings the room's Pro in line with who is playing: when the room changed, a device came or
 * went (`going`: its socket, still listed), or its ten minutes are over. `changed` runs when the
 * game gained Pro (`true`) or lost it.
 */
export function followPro(
	host: ProHost,
	load: () => Promise<RoomState | undefined>,
	changed: (on: boolean, room: RoomState) => Promise<void>,
	{ going, pays }: { going?: WebSocket; pays?: Pays } = {}
): Promise<void> {
	const { ctx, env } = host;
	const look = async () => {
		const room = await load();
		if (!room) return;
		const url = await roomUrl(ctx);
		const ask = pays ?? ((account: string) => hasPlan(env, url, userStub(env, account)));
		const playing = playingAccounts(ctx, room, going);
		const paid = await Promise.all(playing.map((account) => asked(ctx, account, ask)));
		const before = await ctx.storage.get<RoomPro>(PRO_KEY);
		const now = Date.now();
		const next = followPaying(
			before,
			playing.filter((_, i) => paid[i]),
			now
		);
		clearTimeout(timers.get(ctx) ?? null);
		if (next.until !== undefined) {
			// Lost if the room is moved meanwhile: `hasPro` still knows the time, and the next look acts.
			const again = () => void followPro(host, load, changed, { pays });
			timers.set(ctx, setTimeout(again, next.until - now));
		}
		if (next.payer !== before?.payer || next.until !== before?.until) {
			if (next.payer) await ctx.storage.put(PRO_KEY, next);
			else await ctx.storage.delete(PRO_KEY);
		}
		const had = before?.payer !== undefined;
		if (had !== (next.payer !== undefined)) await changed(!had, room);
	};
	const next = (looks.get(ctx) ?? Promise.resolve())
		.then(look)
		.catch((error: unknown) => console.error('room pro', String(error)));
	looks.set(ctx, next);
	return next;
}
