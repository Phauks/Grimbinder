<script lang="ts">
	import RulingsPage from '#lib/features/rulings/RulingsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('rulings.title')}</title>
</svelte:head>

<RulingsPage />
