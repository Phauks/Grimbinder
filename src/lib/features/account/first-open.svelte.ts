/**
 * The first time our own app opens on a device, it asks whether to sign in or go on as a guest,
 * before anything asks for a name (Trevor, 2026-12-26: "we should ask on first load"). The page
 * the app opened at, such as a room's link, waits under it. A browser is never asked.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { launchUpdate } from '#lib/features/about/launch-update.svelte.ts';
import { ownApp } from '#lib/ui/own-app.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import { account } from './account.svelte.ts';
import { ensureSignedIn } from './sign-in-page.ts';

const KEY = 'grim-games:first-open';
/** For this opening of the app only. */
const LATER = 'grim-games:first-open-later';

function putOff(): boolean {
	try {
		return sessionStorage.getItem(LATER) !== null;
	} catch {
		return false;
	}
}

let answered = $state(!ownApp() || readStoredText(KEY) !== undefined || putOff());

function done(): void {
	answered = true;
	// Without storage the app asks again next time, which loses nothing.
	writeStoredText(KEY, 'yes');
}

// Signing in answers it, however the person got there.
account.onChange((user) => {
	if (user && !answered) done();
});

export const firstOpen = {
	/** Whether the root layout shows the question: never over a new build coming in at launch. */
	get asking(): boolean {
		return !answered && account.status !== 'checking' && !account.user && !launchUpdate.showing;
	},
	/** The sign-in page; going back from it asks again. */
	signIn: () => ensureSignedIn(t('account.firstOpen.account')),
	asGuest: done,
	/** Someone going on here with a game from their browser is asked the next time it opens. */
	later(): void {
		if (answered) return;
		answered = true;
		try {
			sessionStorage.setItem(LATER, 'yes');
		} catch {
			// Asked in the game, then.
		}
	}
};
