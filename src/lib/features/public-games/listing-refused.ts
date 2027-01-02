import { AGES } from '#lib/core/ages.ts';
import type { ServerMessage } from '#lib/core/sync/room-protocol.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

type Refused = Extract<ServerMessage, { type: 'listing' }>['refused'];

/** Says why the room turned its listing down; nothing when it didn't. */
export function tellListingRefused(refused: Refused): void {
	if (refused === 'sign-in') toast(t('public-games.listRefusedSignIn'));
	else if (refused === 'age')
		toast(t('public-games.listRefusedAge', { age: AGES['public-games'] }));
	else if (refused === 'suspended') toast(t('public-games.listRefusedSuspended'));
	else if (refused === 'storytellers') toast(t('public-games.listRefusedStorytellers'));
	else if (refused === 'invalid') toast(t('public-games.listRefusedInvalid'));
}
