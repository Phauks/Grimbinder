<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import SettingsLink from '#lib/features/settings/SettingsLink.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('notifications.title')} · {APP_NAME}</title>
</svelte:head>

<!-- Deep link to Settings > Notifications, which the Features page opens. -->
<SettingsLink section="notifications" />
