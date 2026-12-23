import { t } from '#lib/i18n/locale.svelte.ts';

/** The groups a game's settings come in. */
export type SettingsGroup = 'day' | 'phones' | 'bag';

/** Each group with its name, in the order Game settings and the pane's Session list them. */
export const settingsGroups = (): { value: SettingsGroup; label: string }[] => [
	{ value: 'day', label: t('settings.groupDay') },
	{ value: 'phones', label: t('settings.groupPhones') },
	{ value: 'bag', label: t('settings.groupSetup') }
];
