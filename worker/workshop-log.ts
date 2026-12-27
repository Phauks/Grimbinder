/** What an admin does in the Workshop, written in the admin log (admin-log.ts). */
import type { WorkshopAction } from '../src/lib/core/protocol/admin/act-protocol.ts';
import { reportBox, type ReportBoxEnv } from './report-box.ts';
import type { WorkshopApi } from './workshop-api.ts';

/** Done to what someone else wrote on an item, so its line isn't about the item's owner. */
const ON_WORDS: readonly WorkshopAction[] = [
	'review-deleted',
	'issue-closed',
	'issue-opened',
	'issue-deleted'
];

/**
 * Does `change` to an item as an admin, and writes it down when it was done. The owner is asked
 * first, as a taken down item no longer says whose it was.
 */
export async function asAdmin<T>(
	env: ReportBoxEnv,
	store: WorkshopApi,
	admin: string,
	item: string,
	action: WorkshopAction,
	change: () => Promise<T>
): Promise<T> {
	const owner = ON_WORDS.includes(action)
		? undefined
		: (await store.named([item]).catch(() => []))[0]?.author;
	const done = await change();
	if (done) {
		await reportBox(env).addLog({
			at: Date.now(),
			admin,
			action,
			item,
			...(owner && { account: owner })
		});
	}
	return done;
}
