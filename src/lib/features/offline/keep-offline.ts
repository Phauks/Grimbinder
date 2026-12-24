/**
 * Asks the service worker to store files a game will need offline before they are shown,
 * such as every icon on the current script (see `cache-rules.ts`).
 */
import { characterIcon, ICONS_PATH, type Character } from '#lib/core/data/index.ts';
import type { KeepOfflineMessage } from './cache-rules.ts';

/**
 * Icon URLs of these characters: the icon of each official character, and every web image a
 * homebrew character brings (`image`, good side first).
 * Images inlined as `data:` URLs need no storing.
 */
export function iconUrls(characters: readonly Character[]): string[] {
	const urls = new Set<string>();
	for (const character of characters) {
		const icon = characterIcon(character);
		if (icon) {
			urls.add(`${ICONS_PATH}/${icon}`);
			continue;
		}
		const images = typeof character.image === 'string' ? [character.image] : character.image;
		for (const image of images ?? []) {
			// The app's own emoji (the Character builder's) are stored on use too.
			if (/^https?:\/\//i.test(image) || image.startsWith(`${ICONS_PATH}/`)) urls.add(image);
		}
	}
	return [...urls];
}

/** Stores these characters' icons for offline use. Does nothing without a service worker. */
export function keepIconsOffline(characters: readonly Character[]): void {
	keepOffline(iconUrls(characters));
}

/** Stores these files for offline use now. Does nothing without a service worker. */
export function keepOffline(urls: string[]): void {
	if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
	if (urls.length === 0) return;
	const message: KeepOfflineMessage = { type: 'KEEP_OFFLINE', urls };
	navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(message)).catch(() => {});
}
