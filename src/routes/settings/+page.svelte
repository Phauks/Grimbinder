<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import SettingsLink from '#lib/features/settings/SettingsLink.svelte';
</script>

<svelte:head>
	<title>Settings · {APP_NAME}</title>
</svelte:head>

<!-- Deep link: /settings opens the settings modal. -->
<SettingsLink />
