<script lang="ts">
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { supportStatus } from './support-status.svelte.ts';

	/**
	 * Whether the gold Supporter or Pro label shows by this player's name (plan M196): off until
	 * they turn it on. Turning it off always works, also once their Pro has ended.
	 */
	const on = $derived(!!playerSettings.current.showMark);
</script>

<SettingToggle
	label={t('support.mark.show')}
	description={t('support.mark.who')}
	checked={on}
	disabled={!on && !supportStatus.current?.mark}
	onChange={(show) => playerSettings.update({ showMark: show || undefined })}
/>
