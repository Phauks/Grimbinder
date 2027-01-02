import { featuresHere, phaseTab } from '#lib/features/reference/game-words.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The groups a game's settings come in. */
export type SettingsGroup = 'day' | 'room' | 'bag';

/** Each group with its name, in the order Game settings lists them. */
export const settingsGroups = (): { value: SettingsGroup; label: string }[] => [
	{
		value: 'day',
		label: featuresHere().has('vote') ? t('settings.groupDayVotes') : phaseTab('day')
	},
	{ value: 'room', label: t('settings.groupRoom') },
	{ value: 'bag', label: t('settings.groupSetup') }
];
