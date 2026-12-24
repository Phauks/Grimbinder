<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
</script>

<!-- Pinch to zoom in games: every other page always zooms (page-zoom.ts). Per device, never
     synced. -->
<SettingToggle
	label={t('settings.allowZoom')}
	description={t('settings.allowZoomHelp')}
	checked={preferences.current.allowZoom}
	onChange={(allowZoom) => preferences.update({ allowZoom })}
/>
