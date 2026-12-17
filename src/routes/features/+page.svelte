<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ShowcasePage from '#lib/features/showcase/ShowcasePage.svelte';
</script>

<svelte:head>
	<title>{t('showcase.title')}</title>
</svelte:head>

<ShowcasePage />
