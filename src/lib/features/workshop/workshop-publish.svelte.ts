/**
 * What this account published to the Workshop, and which Library item each came from on this
 * device, so Publish on the same item sends a new version of it rather than a second item.
 */
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import {
	WORKSHOP_MINE_API,
	WORKSHOP_PUBLISH_API,
	type WorkshopItem,
	type WorkshopMine,
	type WorkshopPublish,
	type WorkshopPublishResult
} from '#lib/core/workshop/workshop.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** Library item key to the Workshop item id it was published as. */
const KEY = 'grim-games:workshop:published:v1';

function read(): Record<string, string> {
	const stored = readStored(KEY);
	return typeof stored === 'object' && stored !== null && !Array.isArray(stored)
		? (stored as Record<string, string>)
		: {};
}

let fromItems = $state.raw<Record<string, string>>(read());
let mine = $state.raw<WorkshopMine | undefined>();

/** Loads this account's items; nothing while signed out. */
export async function loadMine(): Promise<void> {
	if (account.status !== 'signed-in') return;
	try {
		mine = await call<WorkshopMine>(WORKSHOP_MINE_API);
	} catch (e) {
		if (!(e instanceof AccountApiError)) reportError(e, { area: 'workshop', notify: false });
	}
}

/** The Workshop item the Library item `itemKey` was published as, while this account has it. */
export function publishedItem(itemKey: string): WorkshopItem | undefined {
	const id = fromItems[itemKey];
	return id ? mine?.published.find((item) => item.id === id) : undefined;
}

/** Publishes `item` from the Library item `itemKey`; its Workshop id. */
export async function publishItem(itemKey: string, item: WorkshopPublish): Promise<string> {
	const result = await call<WorkshopPublishResult>(WORKSHOP_PUBLISH_API, 'POST', item);
	if (!result.ok) throw new Error(t(`workshop.publish.refused.${result.reason}`));
	fromItems = { ...fromItems, [itemKey]: result.id };
	// Storage blocked: it is published; the next Publish here starts a new item.
	writeStored(KEY, fromItems);
	await loadMine();
	return result.id;
}

account.onChange(() => {
	mine = undefined;
	void loadMine();
});
