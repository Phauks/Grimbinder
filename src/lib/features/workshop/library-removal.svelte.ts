/**
 * Taking a Workshop item out of the Library from the button that added it (Trevor, 2026-12-25:
 * "Need to be able to remove to library, from same button that added"). It shows as gone at once,
 * and is really deleted when its Undo message goes or its page is left, so Undo has nothing to
 * bring back: its folder, tags, tests and languages never went.
 */
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { undoToast } from '#lib/ui/primitives/toaster.ts';
import { leaving } from './workshop-downloads.svelte.ts';
import { downloadKey, libraryVersion } from './workshop-library.svelte.ts';
import { workshopList } from './workshop-list.svelte.ts';

/** The items in the Library that need item `id`, by name: removing it asks first. */
export const neededBy = (id: string): string[] =>
	workshopList.items
		.filter((item) => item.needs.includes(id) && libraryVersion(item.id) !== undefined)
		.map((item) => item.name);

/** What deletes a Library item, fetched when a removal starts: most visits never need it. */
const deleting = () =>
	Promise.all([
		import('#lib/features/library/remove-item.ts'),
		import('#lib/features/library/library-contents.svelte.ts'),
		loadOfficialData()
	]);

interface Removal {
	id: string;
	ready: ReturnType<typeof deleting>;
	/** Takes its Undo message away. */
	close: () => void;
}

let pending: Removal | undefined;

/** The deletes under way: an item added again waits for its own to end. */
let finishing: Promise<void> = Promise.resolve();

/** Deletes what was taken out, unless it was put back meanwhile; done once it is gone. */
export function finishRemoval(): Promise<void> {
	if (!pending) return finishing;
	const { id, ready, close } = pending;
	pending = undefined;
	close();
	finishing = finishing.then(() => remove(id, ready));
	return finishing;
}

async function remove(id: string, ready: ReturnType<typeof deleting>): Promise<void> {
	try {
		const [{ removeItem }, { LibraryContents }, data] = await ready;
		const key = downloadKey(id);
		if (leaving.has(id) && key !== undefined) {
			await removeItem(key, new LibraryContents(() => data));
		}
	} catch (e) {
		reportError(e, { area: 'library' });
	} finally {
		leaving.delete(id);
	}
}

/** Takes an item out of the Library, with Undo. */
export function takeOut({ id, name, kind }: Pick<WorkshopItem, 'id' | 'name' | 'kind'>): void {
	void finishRemoval();
	leaving.add(id);
	const removal: Removal = { id, ready: deleting(), close: () => {} };
	pending = removal;
	removal.close = undoToast(
		kind === 'bundle' ? t('workshop.unsubscribed') : t('workshop.removed', { name }),
		undefined,
		() => putBack(id),
		() => {
			if (pending === removal) void finishRemoval();
		}
	);
}

/** Undo, or + pressed while the message is still up: nothing was deleted yet. */
export function putBack(id: string): boolean {
	if (pending?.id !== id) return false;
	const { close } = pending;
	pending = undefined;
	leaving.delete(id);
	close();
	return true;
}
