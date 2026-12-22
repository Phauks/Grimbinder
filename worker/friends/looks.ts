/**
 * Who sees an account's Profile look outside games (Trevor, 2026-12-22): its friends, and, once
 * it opens its profile page to everyone, whoever opens that page. Anyone else sees only its
 * username and icon, as before.
 */
import type { ProfileLook } from '../../src/lib/core/profile/look.ts';
import {
	friendPictureApi,
	parseFriendPicturePath
} from '../../src/lib/features/friends/friends-protocol.ts';
import { profilePictureApi } from '../../src/lib/features/friends/friend-scripts-protocol.ts';
import { userStub } from '../account/objects.ts';
import type { AccountLook } from '../account/objects/look.ts';
import type { BookEntry } from './book.ts';
import { fail, friendBook, type FriendsEnv } from './routes.ts';

function withPicture({ look, picture }: AccountLook, link: (rev: number) => string): ProfileLook {
	return picture === undefined ? look : { ...look, picture: link(picture) };
}

/** Each friend's look, by id; empty while the shared data Worker is older than this app. */
export async function friendLooks(
	env: FriendsEnv,
	friends: BookEntry[]
): Promise<Record<string, ProfileLook>> {
	try {
		const looks = await Promise.all(
			friends.map(async ({ id }) => {
				const own = await userStub(env, id).look();
				return [id, withPicture(own, (rev) => friendPictureApi(id, rev))] as const;
			})
		);
		return Object.fromEntries(looks);
	} catch {
		return {};
	}
}

/** The look on the profile page of `username`, held by `accountId`, once it is open to everyone. */
export async function publicLook(
	env: FriendsEnv,
	accountId: string,
	username: string
): Promise<ProfileLook | undefined> {
	const own = await userStub(env, accountId)
		.look()
		.catch(() => undefined);
	return own?.everyone ? withPicture(own, (rev) => profilePictureApi(username, rev)) : undefined;
}

/** The picture `rev` of an account the caller may see; it never changes, so it is kept a while. */
async function picture(env: FriendsEnv, accountId: string, rev: number): Promise<Response> {
	const found = await userStub(env, accountId).lookPicture(rev);
	if (!found) return fail(404, 'Not found');
	return new Response(found.bytes, {
		headers: {
			'Content-Type': found.type,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'",
			'Cache-Control': 'private, max-age=86400'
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
	return friend ? picture(env, asked.id, asked.rev) : fail(404, 'Not found');
}

/** The picture on a profile page that is open to everyone. */
export async function publicPicture(
	env: FriendsEnv,
	accountId: string,
	rev: number
): Promise<Response> {
	const own = await userStub(env, accountId).look();
	return own.everyone ? picture(env, accountId, rev) : fail(404, 'Not found');
}
