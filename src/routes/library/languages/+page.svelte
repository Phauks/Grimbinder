<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LanguagesPage from '#lib/features/library/LanguagesPage.svelte';

	/** The item's key is in the hash, which never reaches the server. */
	const itemKey = $derived(new URLSearchParams(page.url.hash.slice(1)).get('item') ?? '');
</script>

<svelte:head>
	<title>{t('languages.title')}</title>
</svelte:head>

{#key itemKey}
	<LanguagesPage {itemKey} />
{/key}
