/**
 * What this account published to the Workshop, and which Library item each came from on this
 * device, so Publish on the same item sends a new version of it rather than a second item.
 */
import { holdsItsPictures, type ArtPack } from '#lib/core/art/art-pack.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { stampRevision } from '#lib/core/modes/kept-files.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import {
	WORKSHOP_MINE_API,
	WORKSHOP_PUBLISH_API,
	type WorkshopItem,
	type WorkshopMine,
	type WorkshopPublish,
	type WorkshopPublishRequest,
	type WorkshopPublishResult,
	workshopChecksum
} from '#lib/core/workshop/workshop.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { published } from './workshop-downloads.svelte.ts';

let mine = $state.raw<WorkshopMine | undefined>();

/** How the last `loadMine` went, for My items. */
class MineLoad {
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	error = $state('');
	/** What this account published, newest change first; empty until loaded. */
	get items(): WorkshopItem[] {
		return mine?.published ?? [];
	}
}
export const myItems = new MineLoad();

/** Loads this account's items; nothing while signed out. */
export async function loadMine(): Promise<void> {
	if (account.status !== 'signed-in') return;
	myItems.status = 'loading';
	try {
		mine = await call<WorkshopMine>(WORKSHOP_MINE_API);
		myItems.status = 'ready';
	} catch (e) {
		myItems.error = errorMessage(e);
		myItems.status = 'failed';
		if (!(e instanceof AccountApiError)) reportError(e, { area: 'workshop', notify: false });
	}
}

/** What this account published, once `loadMine` has run (Delete account lists them). */
export function myPublished(): readonly WorkshopItem[] | undefined {
	return mine?.published;
}

/** The Workshop item the Library item `itemKey` was published as, while this account has it. */
export function publishedItem(itemKey: string): WorkshopItem | undefined {
	const id = published.get(itemKey);
	return id ? mine?.published.find((item) => item.id === id) : undefined;
}

/**
 * The file as it is published: read by the same checks a download gets (`checkSharedFile`),
 * and a game, mode or rule stamped with the revision it is written for, so later builds read it.
 */
async function sharedFile(item: WorkshopPublish): Promise<unknown> {
	const data = await loadOfficialData();
	const checked = checkSharedFile(
		item.kind,
		item.file,
		data,
		new Set(data.characters.map((c) => c.id))
	);
	if (!checked.ok) throw new Error(t('workshop.publish.notValid', { problem: checked.issues[0] }));
	// A Workshop pack holds its pictures, so its checksum covers them (security review W2).
	if (item.kind === 'art-pack' && !holdsItsPictures(checked.file as ArtPack)) {
		throw new Error(t('workshop.publish.artLinks'));
	}
	const revisioned =
		item.kind === 'game' || item.kind === 'game-mode' || item.kind === 'special-rule';
	return revisioned && isObject(checked.file) ? stampRevision(checked.file) : checked.file;
}

/** Publishes `item` from the Library item `itemKey`; its Workshop id. */
export async function publishItem(itemKey: string, item: WorkshopPublish): Promise<string> {
	const file = await sharedFile(item);
	const checksum = await workshopChecksum(file, item.tests);
	const result = await call<WorkshopPublishResult>(WORKSHOP_PUBLISH_API, 'POST', {
		...item,
		file,
		checksum
	} satisfies WorkshopPublishRequest);
	if (!result.ok) throw new Error(t(`workshop.publish.refused.${result.reason}`));
	published.set(itemKey, result.id);
	await loadMine();
	return result.id;
}

account.onChange(() => {
	mine = undefined;
	void loadMine();
});
