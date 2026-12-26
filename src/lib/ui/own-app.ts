/**
 * Our own app for Android, iPhone, Windows, Mac and Linux (plan M205, programs/app): the site in
 * a window of its own. The app sets `window.saloonApp` before the page's own code runs, and does
 * for the page what its web engine can't. A store's copy can be older than the site, so ask
 * `appCan` before using anything.
 */
import { base64 } from '#lib/core/codes/base64.ts';

/** What an app may offer, as its `can` lists them (programs/app/src/lib.rs). */
export type AppSkill = 'call' | 'save' | 'share' | 'push' | 'carry';

export interface OwnApp {
	system: 'android' | 'ios' | 'windows' | 'macos' | 'linux';
	version: string;
	can: readonly string[];
}

type AppWindow = Window & {
	saloonApp?: OwnApp;
	__TAURI_INTERNALS__?: { invoke(command: string, args?: object): Promise<unknown> };
};

/** The app this page is in; undefined in a browser. */
export function ownApp(): OwnApp | undefined {
	return typeof window === 'undefined' ? undefined : (window as AppWindow).saloonApp;
}

export const appCan = (skill: AppSkill): boolean => ownApp()?.can.includes(skill) ?? false;

/** Asks the app's own side (programs/app/native) for something `appCan` says it does. */
export const askApp = (command: string, args?: object): Promise<unknown> =>
	(window as AppWindow).__TAURI_INTERNALS__!.invoke(`plugin:saloon|${command}`, args);

/** Sent in pieces, so a long recording never sits in memory twice. A multiple of 3 for base64. */
const PART = 3 * 256 * 1024;

/** Whether a file is saved with `saveInApp` here: a page in an app on a phone can't download. */
export const appSaves = (): boolean => appCan('save') || ownApp()?.system === 'ios';

/** iPhone's share sheet, which has Save to Files. False when the person closed it. */
async function saveOnIphone(name: string, blob: Blob): Promise<boolean> {
	try {
		await navigator.share({ files: [new File([blob], name, { type: blob.type })] });
		return true;
	} catch (e) {
		if (e instanceof DOMException && e.name === 'AbortError') return false;
		throw e;
	}
}

/** Asks where to save `blob`, and saves it there. False when the person closed the question. */
export async function saveInApp(name: string, blob: Blob): Promise<boolean> {
	if (!appCan('save')) return saveOnIphone(name, blob);
	const type = blob.type.split(';')[0] || 'application/octet-stream';
	const { chosen } = (await askApp('save_start', { name, type })) as { chosen: boolean };
	if (!chosen) return false;
	try {
		for (let at = 0; at < blob.size; at += PART) {
			const part = new Uint8Array(await blob.slice(at, at + PART).arrayBuffer());
			await askApp('save_part', { data: base64(part) });
		}
	} finally {
		await askApp('save_end');
	}
	return true;
}

/** Opens the system's own Share with a text or a link. */
export const shareInApp = (title: string, text: string): Promise<unknown> =>
	askApp('share', { title, text });

/** A page of the site that a link or a notification pressed outside the app asks for. */
export interface AppLink {
	url: string;
	/** Whose notification it was, on a device with several accounts. */
	account?: string;
}

export function followAppLinks(open: (link: AppLink) => void): () => void {
	const follow = (event: Event) => {
		event.preventDefault();
		open((event as CustomEvent<AppLink>).detail);
	};
	window.addEventListener('saloon-open', follow);
	return () => window.removeEventListener('saloon-open', follow);
}

/**
 * The person closed the app's window while a call runs on this computer (`carry`). `ask` shows the
 * question; `closeApp` closes it after all.
 */
export function followAppClosing(ask: () => void): () => void {
	const closing = (event: Event) => {
		event.preventDefault();
		ask();
	};
	window.addEventListener('saloon-close', closing);
	return () => window.removeEventListener('saloon-close', closing);
}

export const closeApp = (): Promise<unknown> => askApp('close_app');
