/**
 * An account an admin deletes (core/protocol/account/closing.ts; Trevor, 2026-12-27): closed at
 * once, so it is gone for everyone but admins, and erased some nights later unless one of them
 * opens it again. What it wrote among other people's things is set aside until then
 * (worker/set-aside.ts). Someone deleting their own account waits for nothing (delete.ts).
 */
import { SITE_URL } from '../../src/lib/core/brand.ts';
import type { Closing } from '../../src/lib/core/protocol/account/closing.ts';
import { checkDrafts } from '../drafts/routes.ts';
import { forgetSuggested } from '../events/routes.ts';
import { forum } from '../forum/api.ts';
import { eraseGroup, friendGroup } from '../friends/groups.ts';
import { friendBook } from '../friends/routes.ts';
import { liveGameIndex } from '../live-games.ts';
import { forgetSchedule } from '../schedule-routes.ts';
import { workshop } from '../workshop-api.ts';
import { lookAgainFor } from '../voice-channel/look.ts';
import { webhookBook } from '../webhooks/tell.ts';
import { deleteAccount, leaveRecordings } from './delete.ts';
import { directoryStub, userStub } from './objects.ts';
import type { Env } from './routes.ts';

/**
 * Closes it. The account itself comes last, so that when something breaks off before that an
 * admin can press Delete again; every step is safe to repeat. What `readyToGo` (delete.ts) ends,
 * its rulings, its scheduled games, the events it suggested, its webhooks and its devices'
 * notifications don't come back.
 */
export async function closeAccount(env: Env, id: string, closing: Closing): Promise<void> {
	const directory = directoryStub(env);
	if (!directory) throw new Error('No list to erase the account from');
	await directory.close('account', id, closing.until);
	await env.DATA?.showMessages(id, false);
	await workshop(env)?.show(id, false);
	// Nobody has its items' drafts open any more, or it others'; they wait with the items.
	const items = await workshop(env)?.itemsWithDrafts(id);
	await checkDrafts(env, [...(items?.own ?? []), ...(items?.others ?? [])]);
	await forum(env)?.show(id, false);
	await env.DATA?.forgetRulings(id);
	await friendBook(env, id).clearPush();
	await forgetSchedule(env, id);
	await forgetSuggested(env, id);
	await liveGameIndex(env).setAlert(id, null);
	await webhookBook(env, id).forget();
	await leaveRecordings(env, id);
	await userStub(env, id).close(closing);
	await lookAgainFor(env, id);
}

/** Opens it again, with what was set aside. */
export async function reopenAccount(env: Env, id: string, now: number): Promise<void> {
	await env.DATA?.showMessages(id, true);
	await workshop(env)?.show(id, true);
	await forum(env)?.show(id, true);
	await userStub(env, id).reopen(now);
	await directoryStub(env)?.endClosing('account', id);
}

/** Every night (worker/time-limits.ts): what was closed long enough ago is erased. */
export async function eraseClosed(env: Env, now: number): Promise<void> {
	const directory = directoryStub(env);
	const due = ((await directory?.closing()) ?? []).filter(({ until }) => until <= now);
	for (const { kind, id } of due) {
		try {
			await (kind === 'group' ? eraseClosedGroup(env, id) : eraseClosedAccount(env, id, now));
		} catch (error) {
			// The next night tries again; one's trouble doesn't stop the others.
			console.error(`Closed ${kind} not erased`, error);
		}
	}
}

async function eraseClosedAccount(env: Env, id: string, now: number): Promise<void> {
	const { state } = await userStub(env, id).standing();
	// Closing it broke off, and nobody pressed Delete again: it has everything back.
	if (state === 'open') return reopenAccount(env, id, now);
	if (state === 'gone') return directoryStub(env)?.remove(id);
	const kept = await deleteAccount(env, new URL(SITE_URL), id);
	if (kept) throw new Error(kept);
}

async function eraseClosedGroup(env: Env, code: string): Promise<void> {
	if ((await friendGroup(env, code).standing())?.closing) await eraseGroup(env, code);
	else await directoryStub(env)?.endClosing('group', code);
}
