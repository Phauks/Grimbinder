<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import PlansPage from '#lib/features/plans/PlansPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('plans.title')} · ${APP_NAME}`}</title>
</svelte:head>

<PlansPage />
