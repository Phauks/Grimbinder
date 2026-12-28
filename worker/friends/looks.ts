/**
 * Who sees an account's Profile look outside games (Trevor, 2026-12-22): its friends, and, once
 * it opens its profile page to everyone, whoever opens that page. Anyone else sees only its
 * username and icon, as before. Its links to other sites need more to reach everyone: the account
 * must also have said it is 18 or over (Trevor, 2026-12-23), as they lead a stranger past our
 * Report and Block. Its flags can say something personal about it, so friends see them only once
 * it says so, and everyone once it says that too and is 18 or over.
 */
import type { ProfileLook } from '../../src/lib/core/profile/look.ts';
import {
	friendPictureApi,
	parseFriendPicturePath
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { profilePictureApi } from '../../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import { nameStub, userStub } from '../account/objects.ts';
import { usernameKey } from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { ProfileLink } from '../../src/lib/core/profile/links.ts';
import type { AccountLook } from '../account/objects/look.ts';
import { markSeen } from '../payments/plan-mark.ts';
import { pictureState } from '../pictures/state.ts';
import { tellOwner } from '../pictures/tell-owner.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import type { BookEntry } from './book.ts';
import { fail, friendBook, type FriendsEnv } from './routes.ts';

export function lookOf(
	{ look, picture, links, flags }: AccountLook,
	{ showLinks, showFlags }: { showLinks: boolean; showFlags: boolean },
	link: (rev: number) => string
): ProfileLook {
	return {
		...look,
		...(picture === undefined ? {} : { picture: link(picture) }),
		...(links && showLinks ? { links } : {}),
		...(flags && showFlags ? { flags: flags.shown } : {})
	};
}

/** `look` with its mark, when it asks for that to be shown. */
async function marked(
	env: FriendsEnv,
	url: URL | undefined,
	accountId: string,
	own: AccountLook,
	look: ProfileLook
): Promise<ProfileLook> {
	if (!url || !own.showMark) return look;
	const mark = await markSeen(env, url, accountId, own.showMark).catch(() => undefined);
	return mark ? { ...look, mark } : look;
}

/** Each friend's look, by id; empty while the shared data Worker is older than this app. */
export async function friendLooks(
	env: FriendsEnv,
	friends: BookEntry[],
	url?: URL
): Promise<Record<string, ProfileLook>> {
	try {
		const looks = await Promise.all(
			friends.map(async ({ id }) => {
				const own = await userStub(env, id).look();
				const look = lookOf(own, { showLinks: true, showFlags: !!own.flags?.friends }, (rev) =>
					friendPictureApi(id, rev)
				);
				return [id, await marked(env, url, id, own, look)] as const;
			})
		);
		return Object.fromEntries(looks);
	} catch {
		return {};
	}
}

const publicLookOf = (own: AccountLook, username: string): ProfileLook =>
	lookOf(own, { showLinks: own.adult, showFlags: own.adult && !!own.flags?.everyone }, (rev) =>
		profilePictureApi(username, rev)
	);

/** The look on the profile page of `username`, held by `accountId`, once it is open to everyone. */
export async function publicLook(
	env: FriendsEnv,
	accountId: string,
	username: string,
	url: URL
): Promise<ProfileLook | undefined> {
	const own = await userStub(env, accountId)
		.look()
		.catch(() => undefined);
	return own?.everyone ? marked(env, url, accountId, own, publicLookOf(own, username)) : undefined;
}

/** The links `username` shows everyone, for a page other than its profile's (Public games). */
export async function publicLinks(
	env: FriendsEnv,
	username: string
): Promise<ProfileLink[] | undefined> {
	try {
		const holder = await nameStub(env, usernameKey(username)).holder();
		const own = holder ? await userStub(env, holder).look() : undefined;
		return own?.everyone ? publicLookOf(own, username).links : undefined;
	} catch {
		return undefined;
	}
}

/** The picture `rev` of an account the caller may see; it never changes, so it is kept a while. */
export async function sendPicture(
	env: FriendsEnv,
	accountId: string,
	rev: number,
	/** For the account itself, which sees its picture while it waits. */
	own = false
): Promise<Response> {
	const found = await userStub(env, accountId).lookPicture(rev);
	if (!found) return fail(404, 'Not found');
	const hash = await sha256Hex(new Uint8Array(found.bytes));
	const state = await pictureState(env, found.bytes, hash);
	// Its owner still sees one that waits, but nobody one an admin removed.
	if (state === 'removed' || (!own && state !== 'fine')) {
		if (!own) await tellOwner(env, hash, { account: accountId }, state);
		return fail(404, 'Not found');
	}
	return pictureResponse(found, 'private, max-age=86400');
}

/** An account's picture as a browser gets it. */
export function pictureResponse(
	found: { type: string; bytes: ArrayBuffer },
	cache: string,
	more: Record<string, string> = {}
): Response {
	return new Response(found.bytes, {
		headers: {
			'Content-Type': found.type,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'",
			'Cache-Control': cache,
			...more
		}
	});
}

/** `GET /api/friends/picture/<id>/<rev>`: a friend's picture, for `accountId`. */
export async function handleFriendPicture(
	request: Request,
	env: FriendsEnv,
	path: string,
	accountId: string
): Promise<Response | undefined> {
	const asked = parseFriendPicturePath(path);
	if (!asked || request.method !== 'GET') return undefined;
	const { friend } = await friendBook(env, accountId).relationTo(asked.id);
	return friend ? sendPicture(env, asked.id, asked.rev) : fail(404, 'Not found');
}

/** The picture on a profile page that is open to everyone. */
export async function publicPicture(
	env: FriendsEnv,
	accountId: string,
	rev: number
): Promise<Response> {
	const own = await userStub(env, accountId).look();
	return own.everyone ? sendPicture(env, accountId, rev) : fail(404, 'Not found');
}
