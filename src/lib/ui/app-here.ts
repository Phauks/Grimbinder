/**
 * Our own app on this computer (plan M205). No browser can tell whether an app is installed, so
 * this device remembers that it downloaded one, and only then offers to open a page in it.
 */
import { APP_SCHEME } from '#lib/core/protocol/app-files.ts';
import { follow } from './installer.ts';
import { ownApp } from './own-app.ts';
import { readStored, writeStored } from './stored.ts';

const KEY = 'grim-games:own-app:v1';

/** Whether to offer the app here: it was downloaded in this browser, and this isn't it. */
export const offersApp = (): boolean => !ownApp() && readStored(KEY) === true;

/** The app was downloaded in this browser. */
export const appDownloaded = (): void => void writeStored(KEY, true);

/** Opens a page of the site in the app; the browser asks first whether it may. */
export const openInApp = (path: string): void => follow(`${APP_SCHEME}://open${path}`);
