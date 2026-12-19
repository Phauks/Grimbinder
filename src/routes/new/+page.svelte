<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import NewGame from '#lib/features/grimoire/NewGame.svelte';
</script>

<svelte:head>
	<title>{`${t('setup.newGame')} · ${APP_NAME}`}</title>
</svelte:head>

<Page title={t('setup.newGame')}>
	<ErrorBoundary area="grimoire">
		<NewGame />
	</ErrorBoundary>
</Page>
