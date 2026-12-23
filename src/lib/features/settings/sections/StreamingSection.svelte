<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
</script>

<SettingToggle
	label={t('settings.streamerMode')}
	description={t('settings.streamerModeHelp')}
	checked={preferences.current.streamerMode}
	onChange={(streamerMode) => preferences.update({ streamerMode })}
/>
