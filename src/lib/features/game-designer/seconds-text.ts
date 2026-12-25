import { t } from '#lib/i18n/locale.svelte.ts';

/** "None", "1 second", "0.6 seconds": a length of time in a drop-down. */
export const secondsText = (seconds: number): string =>
	seconds === 0 ? t('common.none') : t('narrator.design.seconds', { count: seconds });
