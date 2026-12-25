import { t } from '#lib/i18n/locale.svelte.ts';
import type { PushBlocked } from './device-push.svelte.ts';

/** The few words beside a notification switch this browser can't turn on; none when it can. */
export const pushBlockedNote = (blocked: PushBlocked | undefined): string | undefined =>
	blocked && t(`settings.pushBlocked.${blocked}`);
