/**
 * A room's place in Public games (public-games.ts), split from room.ts: the Storyteller's
 * listing, kept with the room, and what the list shows of it. Only a signed-in Storyteller
 * can list a game, and only signed-in people can join a listed one, so a stranger who
 * misbehaves can be reported and blocked.
 */
import {
	parseListing,
	publicGame,
	type PublicGame,
	type PublicListing
} from '../src/lib/core/sync/public-games.ts';
import type { RoomState, ScriptView } from '../src/lib/core/sync/room.ts';
import { userStub, type AccountEnv } from './account/objects.ts';
import { liveGameIndex, type LiveGameIndex } from './live-games.ts';
import { socketAccount } from './room-accounts.ts';
import { closeSocket, send } from './room-sockets.ts';

const LISTING_KEY = 'listing';
/** The listing host's username, looked up when they list, for their profile link. */
const HOST_KEY = 'listing-host';
/** The country the room was opened from (`Room.open`). */
export const COUNTRY_KEY = 'country';

interface ListingRoom {
	ctx: DurableObjectState;
	env: AccountEnv & { LIVE_GAMES: DurableObjectNamespace<LiveGameIndex> };
}

/**
 * Turns away a phone new to a listed room that isn't signed in (`sign-in`); true when it did.
 * Members already in the room keep coming back as they are.
 */
export async function refusesNewcomer(
	ctx: DurableObjectState,
	ws: WebSocket,
	room: RoomState,
	memberId: string
): Promise<boolean> {
	if (room.members.some((m) => m.memberId === memberId) || socketAccount(ctx, ws)) return false;
	if ((await ctx.storage.get(LISTING_KEY)) === undefined) return false;
	send(ws, { type: 'refused', reason: 'sign-in' });
	closeSocket(ws, 4401, 'Sign in');
	return true;
}

/** The Storyteller's `listing` message: lists the game, changes its listing, or takes it off. */
export async function listingMessage(
	{ ctx, env }: ListingRoom,
	ws: WebSocket,
	listing: unknown
): Promise<void> {
	const code = await ctx.storage.get<string>('code');
	if (!code) return;
	if (listing === null) {
		await unlist(ctx.storage, env, code);
		return send(ws, { type: 'listing', listing: null });
	}
	const account = socketAccount(ctx, ws);
	const current = (await ctx.storage.get<PublicListing>(LISTING_KEY)) ?? null;
	if (!account) return send(ws, { type: 'listing', listing: current, refused: 'sign-in' });
	const checked = parseListing(listing, Date.now());
	if (!checked) return send(ws, { type: 'listing', listing: current, refused: 'invalid' });
	const profile = await userStub(env, account)
		.profile()
		.catch(() => undefined);
	await ctx.storage.put({ [LISTING_KEY]: checked, [HOST_KEY]: profile?.username ?? '' });
	await liveGameIndex(env).list(code);
	send(ws, { type: 'listing', listing: checked });
}

/** Tells the Storyteller's device the listing as it is, when it connects. */
export async function sendListing(storage: DurableObjectStorage, ws: WebSocket): Promise<void> {
	const listing = await storage.get<PublicListing>(LISTING_KEY);
	if (listing) send(ws, { type: 'listing', listing });
}

/** Takes the room off Public games. */
export async function unlist(
	storage: DurableObjectStorage,
	env: { LIVE_GAMES: DurableObjectNamespace<LiveGameIndex> },
	code: string
): Promise<void> {
	await storage.delete([LISTING_KEY, HOST_KEY]);
	await liveGameIndex(env).unlist(code);
}

/** What Public games shows of this room; undefined when it isn't listed. */
export async function roomPublicGame(
	storage: DurableObjectStorage,
	code: string,
	room: RoomState
): Promise<PublicGame | undefined> {
	const listing = await storage.get<PublicListing>(LISTING_KEY);
	if (!listing) return undefined;
	const [script, host, country] = await Promise.all([
		storage.get<ScriptView>('script'),
		storage.get<string>(HOST_KEY),
		storage.get<string>(COUNTRY_KEY)
	]);
	return publicGame(code, room, script?.script, listing, {
		...(host ? { host } : {}),
		...(country ? { country } : {})
	});
}
