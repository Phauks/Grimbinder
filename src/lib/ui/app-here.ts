/**
 * Our own app on this computer (plan M205). No browser can tell whether an app is installed, so
 * this device remembers that it downloaded one, and only then offers to open a page in it.
 */
import { APP_SCHEME } from '#lib/core/protocol/app-files.ts';
import { follow } from './follow.ts';
import { ownApp } from './own-app.ts';
import { readStored, writeStored } from './stored.ts';

const KEY = 'grim-games:own-app:v1';
/** Kept apart, because copies downloaded before the app ran a browser's call would open a page instead. */
const CALLS_KEY = 'grim-games:app-calls:v1';

/** The app was downloaded in this browser. */
export const appKept = (): boolean => readStored(KEY) === true;
export function appDownloaded(): void {
	writeStored(KEY, true);
	writeStored(CALLS_KEY, true);
}
/** The app downloaded in this browser can run the call of a game that's open here. */
export const appRunsCalls = (): boolean => readStored(CALLS_KEY) === true;

/** Whether to offer the app here: this browser downloaded it, and this isn't it. */
export const offersApp = (): boolean => !ownApp() && appKept();

/** Opens a page of the site in the app; the browser asks first whether it may. */
export const openInApp = (path: string): void => follow(`${APP_SCHEME}://open${path}`);
