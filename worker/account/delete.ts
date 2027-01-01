import { OPEN_GIFT } from '../../src/lib/core/payments/open-gifts.ts';
import { usernameKey } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { checkDrafts, withDrafts } from '../drafts/routes.ts';
import { forgetSuggested } from '../events/routes.ts';
import { forgetFriends } from '../friends/routes.ts';
import { forgetShared } from '../friends/shared-plan.ts';
import { endSubscriptions } from '../payments/providers.ts';
import { reportBox } from '../report-box.ts';
import { forgetSchedule } from '../schedule-routes.ts';
import { forum } from '../forum/api.ts';
import { liveGameIndex } from '../live-games.ts';
import { forgetOwned } from '../record/space.ts';
import { forgetRecorded, recordingRooms } from '../record/recorded.ts';
import { promoBook } from '../promo/api.ts';
import { surveyBook } from '../surveys/api.ts';
import { workshop } from '../workshop-api.ts';
import { forgetWritten } from '../room-chat-accounts.ts';
import { webhookBook } from '../webhooks/tell.ts';
import { emailStub, nameStub, userStub } from './objects.ts';
import type { Env } from './routes.ts';

/** Why an account with a paid subscription wasn't deleted. */
const SUBSCRIPTION_KEPT =
	'We couldn’t cancel your subscription, so we haven’t deleted your account. Try again in a minute.';
/** Why an account wasn't deleted while a slow game's room still has what it wrote. */
const MESSAGES_KEPT =
	'Couldn’t delete everything yet, so your account is still here. Try again in a minute.';

/**
 * Ends what an account pays for, and has slow games forget what it wrote: those rooms keep their
 * chat, and only its friend book knows them. When either can't be done, this says why.
 */
export async function readyToGo(env: Env, url: URL, userId: string): Promise<string | undefined> {
	if (!(await endSubscriptions(env, url, userStub(env, userId)))) return SUBSCRIPTION_KEPT;
	return (await forgetWritten(env, userId)) ? undefined : MESSAGES_KEPT;
}

/**
 * A game still recording or streaming it stops: its yes goes, and a recording it owns or a stream
 * it made ends.
 */
export async function leaveRecordings(env: Env, userId: string): Promise<void> {
	for (const room of await recordingRooms(env.RECORDINGS, userId))
		await env.ROOMS.get(env.ROOMS.idFromString(room))
			.recordTakenDown({ account: userId })
			.catch((error: unknown) => console.error('recording room', String(error)));
}

/**
 * Deletes an account and everything stored for it, and frees its email and username: from
 * Account settings, or some nights after an admin closed it (closed.ts). When it can't go yet
 * (`readyToGo`), the account stays, and this says why.
 */
export async function deleteAccount(
	env: Env,
	url: URL,
	userId: string
): Promise<string | undefined> {
	const kept = await readyToGo(env, url, userId);
	if (kept) return kept;
	const given = await userStub(env, userId).giftsGiven();
	const byLink = await reportBox(env).openGiftsFrom(userId);
	// The reports it sent, and what it wrote with its gifts.
	await reportBox(env).forget(userId);
	// Its name on the Pro it bought for others, who keep that.
	const gave = new Set([...given.map(({ toId }) => toId), ...byLink.map(({ usedBy }) => usedBy)]);
	await Promise.all(
		[...gave]
			.filter((toId) => toId && toId !== OPEN_GIFT)
			.map((toId) => userStub(env, toId!).gift({ forget: userId }))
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
	// The events it suggested that nobody has looked at yet.
	await forgetSuggested(env, userId);
	// The public games it wanted to hear about.
	await liveGameIndex(env).setAlert(userId, null);
	// Its webhooks, and what was on its way to them.
	await webhookBook(env, userId).forget();
	// What it published in the Workshop goes too, and its favourites stop counting.
	// With the drafts of those items; it is out of the drafts of others' at once.
	const items = await workshop(env)?.itemsWithDrafts(userId);
	await withDrafts(env, items?.own ?? [], async () => workshop(env)?.forget(userId));
	await checkDrafts(env, items?.others ?? []);
	// The codes it used, which still count as used.
	await promoBook(env)?.forget(userId);
	// The gifts it got for a survey, and the answers it put its name to.
	await surveyBook(env)?.forget(userId);
	// What it wrote in the forum; others' replies stay, under a deleted post.
	await forum(env)?.forget(userId);
	await leaveRecordings(env, userId);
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
