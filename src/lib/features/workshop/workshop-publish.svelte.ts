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
import type { WorkshopInvitation } from '#lib/core/workshop/workshop-people.ts';
import type { SellerInfo } from '#lib/core/payments/sales.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { published } from './workshop-downloads.svelte.ts';

let mine = $state.raw<WorkshopMine | undefined>();

/** How the last `loadMine` went, for My items. */
class MineLoad {
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	error = $state('');
	/** What this account published or works on, newest change first; empty until loaded. */
	readonly items = $derived(
		[...(mine?.published ?? []), ...(mine?.shared ?? [])].sort((a, b) => b.updated - a.updated)
	);
	/** The invitations it hasn't answered. */
	get invitations(): readonly WorkshopInvitation[] {
		return mine?.invitations ?? [];
	}
	/** The teams it may publish as. */
	get teams(): readonly string[] {
		return mine?.teams ?? [];
	}
	/** Other accounts' items it was added to, to download or test. */
	get given(): readonly WorkshopItem[] {
		return mine?.given ?? [];
	}
	/** Whether it can be paid for what it sells; undefined while sales are off. */
	get selling(): SellerInfo | undefined {
		return mine?.selling;
	}
	/** What it bought. */
	get bought(): WorkshopMine['bought'] {
		return mine?.bought ?? [];
	}
	/** Its item's newest version, a beta that waits for its release or not. */
	newest(item: WorkshopItem): number {
		return mine?.betas[item.id] ?? item.version;
	}
	/** Who one of its items can be handed over to. */
	collaborators(id: string): readonly string[] {
		return mine?.collaborators[id] ?? [];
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

/** What this account itself published, once `loadMine` has run (Delete account lists them). */
export function myPublished(): readonly WorkshopItem[] | undefined {
	return mine?.published;
}

/**
 * The Workshop item that Publish on the Library item `itemKey` makes a new version of: the one
 * it was published as here, else the one it was downloaded as (`from`), while this account
 * published it or works on it.
 */
export function publishedItem(itemKey: string, from?: string): WorkshopItem | undefined {
	const find = (id: string | undefined) =>
		id === undefined ? undefined : myItems.items.find((item) => item.id === id);
	return find(published.get(itemKey)) ?? find(from);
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

/**
 * Publishes `item` from the Library item `itemKey`, a new one as the team `as` when given; its
 * Workshop id and version.
 */
export async function publishItem(
	itemKey: string,
	item: WorkshopPublish,
	as?: string
): Promise<{ id: string; version: number }> {
	const file = await sharedFile(item);
	const checksum = await workshopChecksum(file, item.tests);
	const result = await call<WorkshopPublishResult>(WORKSHOP_PUBLISH_API, 'POST', {
		...item,
		file,
		checksum,
		...(as ? { as } : {})
	} satisfies WorkshopPublishRequest);
	if (!result.ok) throw new Error(t(`workshop.publish.refused.${result.reason}`));
	published.set(itemKey, result.id);
	await loadMine();
	return { id: result.id, version: result.version };
}

account.onChange(() => {
	mine = undefined;
	void loadMine();
});
