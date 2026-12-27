import { usernameKey } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { checkDrafts, withDrafts } from '../drafts/routes.ts';
import { forgetFriends } from '../friends/routes.ts';
import { forgetShared } from '../friends/shared-plan.ts';
import { endSubscriptions } from '../payments/providers.ts';
import { reportBox } from '../report-box.ts';
import { forgetSchedule } from '../schedule-routes.ts';
import { forum } from '../forum/api.ts';
import { liveGameIndex } from '../live-games.ts';
import { forgetOwned } from '../record/space.ts';
import { forgetRecorded, recordingRooms } from '../record/recorded.ts';
import { workshop } from '../workshop-api.ts';
import { forgetWritten } from '../room-chat-accounts.ts';
import { emailStub, nameStub, userStub } from './objects.ts';
import type { Env } from './routes.ts';

/** Why an account with a paid subscription wasn't deleted. */
const SUBSCRIPTION_KEPT =
	'We couldn’t cancel your subscription, so we haven’t deleted your account. Try again in a minute.';
/** Why an account wasn't deleted while a slow game's room still has what it wrote. */
const MESSAGES_KEPT =
	'Couldn’t delete everything yet, so your account is still here. Try again in a minute.';

/**
 * Deletes an account and everything stored for it, and frees its email and username: from
 * Account settings, or by an admin (plan S27). When a paid subscription couldn't be ended, or a
 * slow game's room couldn't forget what it wrote, the account stays, and this says why.
 */
export async function deleteAccount(
	env: Env,
	url: URL,
	userId: string
): Promise<string | undefined> {
	if (!(await endSubscriptions(env, url, userStub(env, userId)))) return SUBSCRIPTION_KEPT;
	// What it wrote in slow games, whose rooms keep their chat and only its friend book knows.
	if (!(await forgetWritten(env, userId))) return MESSAGES_KEPT;
	// The reports it sent.
	await reportBox(env).forget(userId);
	// Its name on the Pro it bought for friends, who keep that.
	const given = await userStub(env, userId).giftsGiven();
	await Promise.all(
		[...new Set(given.map(({ toId }) => toId))].map((toId) =>
			userStub(env, toId).gift({ forget: userId })
		)
	);
	// The Pro plan it shares, or is on.
	await forgetShared(env, userId);
	// Those it hasn't paid for yet: a payment that still comes through goes back (payments/gifts.ts).
	await reportBox(env).leaveGifts(await userStub(env, userId).giftOrders(), Date.now());
	// What it wrote to others, before its friend book, which knows where, is gone.
	await env.DATA?.forgetMessages(userId);
	// The rulings it asked about, and its answers.
	await env.DATA?.forgetRulings(userId);
	// Everyone this account was friends with, asked or blocked forgets it first.
	await forgetFriends(env, userId);
	// It leaves every scheduled game, and the games it posted are cancelled.
	await forgetSchedule(env, userId);
	// The public games it wanted to hear about.
	await liveGameIndex(env).setAlert(userId, null);
	// What it published in the Workshop goes too, and its favourites stop counting.
	// With the drafts of those items; it is out of the drafts of others' at once.
	const works = await workshop(env)?.mine(userId, null);
	await withDrafts(env, works?.published.map(({ id }) => id) ?? [], async () =>
		workshop(env)?.forget(userId)
	);
	await checkDrafts(env, works?.shared.map(({ id }) => id) ?? []);
	// What it wrote in the forum; others' replies stay, under a deleted post.
	await forum(env)?.forget(userId);
	// A game still recording or streaming it stops: its yes goes, and a recording it owns or a
	// stream it made ends.
	for (const room of await recordingRooms(env.RECORDINGS, userId))
		await env.ROOMS.get(env.ROOMS.idFromString(room))
			.recordTakenDown({ account: userId })
			.catch((error: unknown) => console.error('recording room', String(error)));
	// The call recordings it owned as a Pro member, everyone's part of them too.
	await forgetOwned(env.RECORDINGS, userId);
	// And what was recorded of it in others' recordings, by the keys it held.
	await forgetRecorded(env.RECORDINGS, userId);
	const { email, usernames } = await userStub(env, userId).deleteAccount();
	if (email) {
		await emailStub(env, email).forget(userId);
	}
	for (const username of usernames) {
		await nameStub(env, usernameKey(username)).release(userId);
	}
	return undefined;
}
