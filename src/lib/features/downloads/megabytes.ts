import { t } from '#lib/i18n/locale.svelte.ts';

/** "9.8 MB". */
export const megabytes = (bytes: number): string =>
	t('downloads.size', { size: (bytes / 1e6).toFixed(1) });
