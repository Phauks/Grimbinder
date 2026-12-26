/**
 * The first time our own app opens on a device, it asks whether to sign in or go on as a guest,
 * before anything asks for a name (Trevor, 2026-12-26: "we should ask on first load"). The page
 * the app opened at, such as a room's link, waits under it. A browser is never asked.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { ownApp } from '#lib/ui/own-app.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import { account } from './account.svelte.ts';
import { ensureSignedIn } from './sign-in-page.ts';

const KEY = 'grim-games:first-open';
let answered = $state(!ownApp() || readStoredText(KEY) !== undefined);

function done(): void {
	answered = true;
	// Without storage the app asks again next time, which loses nothing.
	writeStoredText(KEY, 'yes');
}

export const firstOpen = {
	/** Whether the root layout shows the question. */
	get asking(): boolean {
		return !answered && account.status !== 'checking' && account.status !== 'signed-in';
	},
	/** The sign-in page; going back from it asks again. */
	async signIn(): Promise<void> {
		if (await ensureSignedIn(t('account.firstOpen.account'))) done();
	},
	asGuest: done
};
