/**
 * Saved games, ended ones included, follow the signed-in account (Trevor, 2026-12-18: "account
 * sync should sync everything"). A game being played is sent as it goes, so another device can
 * carry on from the last few seconds; the same game changed on two devices is kept as two.
 *
 * Every page loads this module, so it only registers the kind; the part that reads and writes
 * games (`games-sync-device.svelte.ts`) needs the game engine and loads once someone is signed in.
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { firstSignIn } from '#lib/features/account/first-sign-in.svelte.ts';
import { accountSync } from '#lib/features/account/sync/sync.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

const device = () => import('./games-sync-device.svelte.ts');

accountSync.register('game', {
	copied: () => toast(t('account.sync.gameTwice'), t('account.sync.gameTwiceDetail'))
});

firstSignIn.register('game', {
	count: async () => (await device()).offerCount(),
	upload: async () => (await device()).join(),
	skip: async () => (await device()).setAside()
});

account.onChange((user) => {
	// Offline, the games stay on the device until the app opens online again.
	if (user)
		void device().then(
			(games) => games.start(),
			() => undefined
		);
});
