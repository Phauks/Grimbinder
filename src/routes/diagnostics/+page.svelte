<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import DiagnosticsActions from '#lib/features/errors/DiagnosticsActions.svelte';
	import DiagnosticsPanel from '#lib/features/errors/DiagnosticsPanel.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('errors.diag.title')} · {APP_NAME}</title>
</svelte:head>

<!-- The details for a problem report, on their own page (Trevor, 2026-12-26); they sat closed
     under About before. Copy and Download stand on the title's row. -->
<Page title={t('errors.diag.title')}>
	{#snippet actions()}<DiagnosticsActions />{/snippet}
	<DiagnosticsPanel />
</Page>
