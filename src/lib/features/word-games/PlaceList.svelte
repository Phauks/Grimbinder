<script lang="ts">
	import type { PlaceRules } from '#lib/core/word-games/place-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import WordGrid from './WordGrid.svelte';

	/** Every place a round may be at, for the questions and the guess. */
	let { rules, columns }: { rules: PlaceRules; columns: number } = $props();
</script>

<WordGrid
	words={rules.places.map((p) => p.name)}
	label={t('word-games.everyPlace')}
	{columns}
	testid="{rules.id}-places"
/>
