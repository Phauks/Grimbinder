/**
 * Where this device keeps which Workshop items it downloaded (`workshop-library.svelte.ts`),
 * apart from the Library's code so the app can tell whether there are any without loading it.
 */
import { readStored } from '#lib/ui/stored.ts';

export const DOWNLOADS_KEY = 'grim-games:workshop:downloads:v1';

/** Whether this device ever downloaded a Workshop item. */
export function hasWorkshopDownloads(): boolean {
	const stored = readStored(DOWNLOADS_KEY);
	return typeof stored === 'object' && stored !== null && Object.keys(stored).length > 0;
}
