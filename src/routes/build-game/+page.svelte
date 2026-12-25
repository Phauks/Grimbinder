<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { APP_NAME } from '#lib/core/brand.ts';
	import GameDesignerPage from '#lib/features/game-designer/GameDesignerPage.svelte';
</script>

<svelte:head>
	<title>{t('modes.builder.pageTitle')} · {APP_NAME}</title>
</svelte:head>

<GameDesignerPage />
