<script lang="ts">
	import { SPYFALL_PLACES } from '#lib/core/word-games/spyfall.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import WordGrid from './WordGrid.svelte';

	/** Every place a round may be at, for the questions and the Spy's guess. */
	let { columns }: { columns: number } = $props();
</script>

<WordGrid
	words={SPYFALL_PLACES.map((p) => p.name)}
	label={t('word-games.everyPlace')}
	{columns}
	testid="spyfall-places"
/>
