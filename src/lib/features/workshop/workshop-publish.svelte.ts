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
import type { CreditedAccount, CreditRequest } from '#lib/core/workshop/credited-accounts.ts';
import { withoutCredits } from '#lib/core/workshop/item-credits.ts';
import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
import type { WorkshopInvitation } from '#lib/core/workshop/workshop-people.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { published, startedFrom } from './workshop-downloads.svelte.ts';
import { rememberItems } from './known-items.ts';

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
	get invitations(): readonly (WorkshopInvitation | CreditRequest)[] {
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
		rememberItems([...mine.published, ...mine.shared, ...mine.given]);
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
export function publishedItem(
	itemKey: string | undefined,
	from?: string
): WorkshopItem | undefined {
	const find = (id: string | undefined) =>
		id === undefined ? undefined : myItems.items.find((item) => item.id === id);
	return find(itemKey === undefined ? undefined : published.get(itemKey)) ?? find(from);
}

/** The accounts on the credits of an item this account works on, asked ones too. */
export const creditedAccounts = (id: string): readonly CreditedAccount[] =>
	mine?.credited[id] ?? [];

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

/** Someone published version `newest` after the one this device started from. */
export class NewerVersion extends Error {
	constructor(
		readonly newest: number,
		readonly by: string
	) {
		super(t('workshop.publish.newer.title', { name: by, version: versionLabel(newest) }));
	}
}

/**
 * Publishes `item` from the Library item `itemKey`, or a draft edited with others that is in no
 * Library, a new one as the team `as` when given; its Workshop id and version.
 */
export async function publishItem(
	itemKey: string | undefined,
	item: WorkshopPublish & Pick<WorkshopPublishRequest, 'accounts' | 'over'>,
	as?: string
): Promise<{ id: string; version: number }> {
	// Its credits go beside the file, where a name can still be taken off every version.
	const file = withoutCredits(await sharedFile(item));
	const checksum = await workshopChecksum(file, item.tests, item.languages);
	// Its file and pictures may be several megabytes.
	const result = await call<WorkshopPublishResult>(
		WORKSHOP_PUBLISH_API,
		'POST',
		{ ...item, file, checksum, ...(as ? { as } : {}) } satisfies WorkshopPublishRequest,
		{},
		SLOW_FETCH_TIMEOUT_MS
	);
	if (!result.ok && result.reason === 'who') {
		throw new Error(t('workshop.publish.refused.who', { name: result.who }));
	}
	if (!result.ok && result.reason === 'newer') throw new NewerVersion(result.newest, result.by);
	if (!result.ok) throw new Error(t(`workshop.publish.refused.${result.reason}`));
	if (itemKey !== undefined) {
		published.set(itemKey, result.id);
		startedFrom.set(itemKey, result.version);
	}
	await loadMine();
	return { id: result.id, version: result.version };
}

account.onChange(() => {
	mine = undefined;
	void loadMine();
});
