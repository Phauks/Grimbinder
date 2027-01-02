/**
 * A room's place in Public games (public-games.ts), split from room.ts: the Storyteller's
 * listing, kept with the room, and what the list shows of it. Only a signed-in Storyteller
 * can list a game, and only signed-in people can join a listed one, so a stranger who
 * misbehaves can be reported and blocked.
 */
import {
	asksRecordingConsent,
	parseListing,
	publicGame,
	type PublicGame,
	type PublicListing
} from '../src/lib/core/sync/public-games.ts';
import {
	isWaiting,
	isUnasked,
	withoutUnaskedNames,
	type RoomPreview,
	type RoomState,
	type ScriptView
} from '../src/lib/core/sync/room.ts';
import { agreesToSlow, slowTerms } from '../src/lib/core/sync/slow-game.ts';
import type { ListingRefusal } from '../src/lib/core/sync/room-refused.ts';
import { isShared, storytellersOf } from '../src/lib/core/sync/room-storytellers.ts';
import { refusesSpectator } from '../src/lib/core/sync/room-spectators.ts';
import { acceptsJoinRules, stampJoinRules } from '../src/lib/core/join-rules/join-rules.ts';
import { isSuspended, publicPlayRefusal, userStub, type AccountEnv } from './account/objects.ts';
import { liveGameIndex, type LiveGameIndex } from './live-games.ts';
import { socketAccount } from './room-accounts.ts';
import { closeSocket, refuse, send, type Attachment } from './room-sockets.ts';

export const LISTING_KEY = 'listing';
/** The listing host's username, looked up when they list, for their profile link. */
const HOST_KEY = 'listing-host';
/** That host's account, whose Storyteller rating shows beside its name while it shares one. */
const HOST_ACCOUNT_KEY = 'listing-host-account';
/**
 * The room was in Public games before it rested (room-rest.ts). It isn't listed again by itself,
 * but strangers may have its code, so it asks what a listed one does of whoever is new to it.
 */
export const WAS_LISTED_KEY = 'was-listed';
/** The country the room was opened from (`Room.open`). */
export const COUNTRY_KEY = 'country';

export interface ListingRoom {
	ctx: DurableObjectState;
	env: AccountEnv & { LIVE_GAMES: DurableObjectNamespace<LiveGameIndex> };
}

/**
 * Turns away a phone new to a room that keeps spectators out once it could only watch
 * (`spectators`, core/sync/room-spectators.ts), and one new to a listed room that isn't
 * signed in (`sign-in`), whose account hasn't said it is 18 or over (`age`) or is suspended
 * (`suspended`), or that didn't accept the listing's rules as they are now (`rules`,
 * core/join-rules: `accepted.rules` is the time of the rules it accepted) or agree to being
 * recorded when the listing says it is (`recorded`), and one new to a slow game, listed or not,
 * that wasn't told what it keeps (`slow`); true when it did. Members already in the
 * room keep coming back, once they may be there if it turned public meanwhile (`now-public`).
 */
export async function refusesNewcomer(
	{ ctx, env }: ListingRoom,
	ws: WebSocket,
	room: RoomState,
	memberId: string,
	accepted: { rules?: unknown; recorded?: unknown; slow?: unknown; standIn?: unknown }
): Promise<boolean> {
	// Someone waiting was let through this when they asked: the Storyteller decides now.
	if (room.members.some((m) => m.memberId === memberId) || isWaiting(room, memberId)) {
		if (!isUnasked(room, memberId) || !(await isPublic(ctx.storage))) return false;
		const refusal = await publicRefusal(ctx, env, ws);
		if (!refusal) return false;
		if (refusal === 'suspended') refuse(ws, refusal, 4403, 'Suspended');
		else refuseNowPublic(ws);
		return true;
	}
	if (refusesSpectator(room, memberId)) {
		send(ws, { type: 'refused', reason: 'spectators' });
		closeSocket(ws, 4403, 'No spectators');
		return true;
	}
	const listing = await ctx.storage.get<PublicListing>(LISTING_KEY);
	if ((await isPublic(ctx.storage)) && (await refusesFromList(ctx, env, ws, listing, accepted)))
		return true;
	if (agreesToSlow(slowTerms(room.public), accepted)) return false;
	send(ws, { type: 'refused', reason: 'slow' });
	closeSocket(ws, 4403, 'Slow game');
	return true;
}

/** Whether strangers may be in the room: it is in Public games, or was before it rested. */
async function isPublic(storage: DurableObjectStorage): Promise<boolean> {
	const [listing, was] = await Promise.all([storage.get(LISTING_KEY), storage.get(WAS_LISTED_KEY)]);
	return listing !== undefined || was !== undefined;
}

/** Why this device may not be in a public room: nobody signed in, under 18 or suspended. */
async function publicRefusal(ctx: DurableObjectState, env: AccountEnv, ws: WebSocket) {
	const account = socketAccount(ctx, ws);
	return account ? publicPlayRefusal(env, account) : 'sign-in';
}

const refuseNowPublic = (ws: WebSocket) => refuse(ws, 'now-public', 4403, 'Public now');

type Inside = Extract<Attachment, { role: 'player' | 'waiting' }>;

const insideOf = (ws: WebSocket): Inside | undefined => {
	const who = ws.deserializeAttachment() as Attachment | null;
	return who?.role === 'player' || who?.role === 'waiting' ? who : undefined;
};

/** The people in the room or waiting now who may be in a public one. */
export async function adultsInside({
	ctx,
	env
}: Omit<ListingRoom, 'env'> & { env: AccountEnv }): Promise<Set<string>> {
	const may = await Promise.all(
		ctx.getWebSockets().map(async (ws) => {
			const who = insideOf(ws);
			// An account that can't be read is asked as it comes back.
			const refusal = who && (await publicRefusal(ctx, env, ws).catch(() => 'age'));
			return who && !refusal ? [who.memberId] : [];
		})
	);
	return new Set(may.flat());
}

/** The room turned public: those who may stay are told, the others leave until they may. */
export function tellNowPublic(ctx: DurableObjectState, room: RoomState): void {
	for (const ws of ctx.getWebSockets()) {
		const who = insideOf(ws);
		if (!who) continue;
		if (isUnasked(room, who.memberId)) refuseNowPublic(ws);
		else if (who.memberId !== room.waiting?.host) send(ws, { type: 'now-public' });
	}
}

/** What such a room asks of someone new to it. */
async function refusesFromList(
	ctx: DurableObjectState,
	env: AccountEnv,
	ws: WebSocket,
	listing: PublicListing | undefined,
	accepted: { rules?: unknown; recorded?: unknown }
): Promise<boolean> {
	const account = socketAccount(ctx, ws);
	if (!account) {
		send(ws, { type: 'refused', reason: 'sign-in' });
		closeSocket(ws, 4401, 'Sign in');
		return true;
	}
	const refusal = await publicPlayRefusal(env, account);
	if (refusal) {
		send(ws, { type: 'refused', reason: refusal });
		closeSocket(ws, 4403, refusal === 'age' ? 'Age' : 'Suspended');
		return true;
	}
	if (!listing) return false;
	if (!acceptsJoinRules(listing.rules, accepted.rules)) {
		send(ws, { type: 'refused', reason: 'rules' });
		closeSocket(ws, 4403, 'Rules');
		return true;
	}
	if (!asksRecordingConsent(listing) || accepted.recorded === true) return false;
	send(ws, { type: 'refused', reason: 'recorded' });
	closeSocket(ws, 4403, 'Recorded');
	return true;
}

/** Whether this device may not run a listed game, which only an adult's account lists. */
export async function refusesRunner(
	{ ctx, env }: { ctx: DurableObjectState; env: AccountEnv },
	ws: WebSocket
): Promise<boolean> {
	if (!(await isPublic(ctx.storage))) return false;
	return !!(await publicRefusal(ctx, env, ws));
}

/** Whether a suspended account is writing in a listed room, where strangers read it. */
export async function writesSuspended(
	{ ctx, env }: { ctx: DurableObjectState; env: AccountEnv },
	ws: WebSocket
): Promise<boolean> {
	const account = socketAccount(ctx, ws);
	return account !== undefined && (await isPublic(ctx.storage)) && isSuspended(env, account);
}

/** What a listed room is called on Public games; undefined for one that isn't listed. */
export async function listedName(storage: DurableObjectStorage): Promise<string | undefined> {
	return (await storage.get<PublicListing>(LISTING_KEY))?.name;
}

/**
 * A listed room's name, rules and whether it is recorded, and what a slow game keeps, for the
 * join screen to show before joining; undefined when there is nothing to agree to.
 */
export async function joinTerms(
	storage: DurableObjectStorage,
	room: RoomState
): Promise<RoomPreview['joinRules']> {
	const listing = await storage.get<PublicListing>(LISTING_KEY);
	const recorded = !!listing && asksRecordingConsent(listing);
	const slow = slowTerms(room.public);
	if (!listing?.rules && !recorded && !slow.slow) return undefined;
	return {
		name: listing?.name ?? '',
		...(listing?.rules ? { rules: listing.rules } : {}),
		...(recorded ? { recorded: true } : {}),
		...slow
	};
}

/** Whether someone who runs the game too, or may come back to run it, isn't an adult signed in. */
async function othersRefused(ctx: DurableObjectState, env: AccountEnv): Promise<boolean> {
	const room = await ctx.storage.get<RoomState>('room');
	if (!room || !isShared(room)) return false;
	const accounts = new Map(
		ctx.getWebSockets().flatMap((ws) => {
			const who = ws.deserializeAttachment() as Attachment | null;
			return who?.role === 'host' ? [[who.id, socketAccount(ctx, ws)] as const] : [];
		})
	);
	for (const { id } of storytellersOf(room)) {
		const account = accounts.get(id);
		if (!account || (await publicPlayRefusal(env, account))) return true;
	}
	return false;
}

/** `public`: it wasn't listed before. */
export type ListingChange = 'public' | 'changed' | 'off';

/**
 * The Storyteller's `listing` message: lists the game, changes its listing, or takes it off.
 * What became of it; undefined when nothing changed.
 */
export async function listingMessage(
	{ ctx, env }: ListingRoom,
	ws: WebSocket,
	listing: unknown
): Promise<ListingChange | undefined> {
	const code = await ctx.storage.get<string>('code');
	const refuse = (listing: PublicListing | null, refused: ListingRefusal) => {
		send(ws, { type: 'listing', listing, refused });
		return undefined;
	};
	if (!code) return undefined;
	if (listing === null) {
		await unlist(ctx.storage, env, code);
		send(ws, { type: 'listing', listing: null });
		return 'off';
	}
	const account = socketAccount(ctx, ws);
	const current = (await ctx.storage.get<PublicListing>(LISTING_KEY)) ?? null;
	if (!account) return refuse(current, 'sign-in');
	const now = Date.now();
	const refusal = await publicPlayRefusal(env, account);
	if (refusal) return refuse(current, refusal);
	if (await othersRefused(ctx, env)) return refuse(current, 'storytellers');
	const checked = parseListing(listing, now);
	if (!checked) return refuse(current, 'invalid');
	// The same rules keep their time, so nobody accepts them again; changed ones are stamped now.
	const rules = stampJoinRules(current?.rules, checked.rules, now);
	if (rules) checked.rules = rules;
	const profile = await userStub(env, account)
		.profile()
		.catch(() => undefined);
	await ctx.storage.put({
		[LISTING_KEY]: checked,
		[HOST_KEY]: profile?.username ?? '',
		[HOST_ACCOUNT_KEY]: account
	});
	await liveGameIndex(env).list(code, account);
	send(ws, { type: 'listing', listing: checked });
	return current ? 'changed' : 'public';
}

/** Tells the Storyteller's device the listing as it is, when it connects. */
export async function sendListing(storage: DurableObjectStorage, ws: WebSocket): Promise<void> {
	const listing = await storage.get<PublicListing>(LISTING_KEY);
	// One it came off as the room rested is news to a device that was in it all along.
	if (listing || (await storage.get(WAS_LISTED_KEY)))
		send(ws, { type: 'listing', listing: listing ?? null });
}

/** Takes the room off Public games. */
export async function unlist(
	storage: DurableObjectStorage,
	env: { LIVE_GAMES: DurableObjectNamespace<LiveGameIndex> },
	code: string
): Promise<void> {
	await storage.delete([LISTING_KEY, HOST_KEY, HOST_ACCOUNT_KEY]);
	await liveGameIndex(env).unlist(code);
}

/** Asked each time, so a rating its Storyteller stops sharing is gone at once. */
async function hostRating(storage: DurableObjectStorage, env: AccountEnv) {
	const account = await storage.get<string>(HOST_ACCOUNT_KEY);
	if (!account) return undefined;
	return userStub(env, account)
		.storytellerRating(Date.now())
		.catch(() => undefined);
}

/** What Public games shows of this room; undefined when it isn't listed. */
export async function roomPublicGame(
	storage: DurableObjectStorage,
	env: AccountEnv,
	code: string,
	room: RoomState
): Promise<PublicGame | undefined> {
	const listing = await storage.get<PublicListing>(LISTING_KEY);
	if (!listing) return undefined;
	const [script, host, country, rating] = await Promise.all([
		storage.get<ScriptView>('script'),
		storage.get<string>(HOST_KEY),
		storage.get<string>(COUNTRY_KEY),
		hostRating(storage, env)
	]);
	return publicGame(code, withoutUnaskedNames(room), script?.script, listing, {
		...(host ? { host } : {}),
		...(country ? { country } : {}),
		...(host && rating ? { hostRating: { rating: rating.rating, players: rating.players } } : {}),
		...(script?.file ? { scriptFile: script.file } : {})
	});
}
