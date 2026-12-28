<script lang="ts">
	import { page } from '$app/state';
	import LanguagesPage from '#lib/features/library/LanguagesPage.svelte';

	/** The item's key is in the hash, which never reaches the server. */
	const itemKey = $derived(new URLSearchParams(page.url.hash.slice(1)).get('item') ?? '');
</script>

{#key itemKey}
	<LanguagesPage {itemKey} />
{/key}
