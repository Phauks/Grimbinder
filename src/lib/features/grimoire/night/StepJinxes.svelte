<script lang="ts">
	import type { NightStep } from '#lib/core/rules/night/night-order.ts';
	import { jinxesOnStep } from '#lib/core/rules/jinxes/jinxes.ts';
	import JinxNote from '#lib/features/characters/JinxNote.svelte';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { gameJinxes } from '#lib/features/game/game-jinxes.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * The step's character's jinxes with characters in play, word for word, where the
	 * Storyteller runs it (L107; https://wiki.bloodontheclocktower.com/Djinn).
	 */
	interface Props {
		grimoire: Grimoire;
		step: NightStep;
	}
	let { grimoire, step }: Props = $props();
	const shown = $derived.by(() => {
		const id = step.character?.id;
		if (!id) return [];
		const { jinxes, inPlay } = gameJinxes(grimoire.game, officialData.current);
		return jinxesOnStep(jinxes, id, inPlay);
	});
</script>

{#if shown.length > 0}
	<h3>{t('characters.jinxes')}</h3>
	<ul data-testid="step-jinxes">
		{#each shown as jinx (jinx.characters.join('+'))}
			<li><JinxNote {jinx} characters={grimoire.open.characters} /></li>
		{/each}
	</ul>
{/if}

<style>
	h3 {
		margin: var(--space-2) 0 var(--space-1);
		font-size: 1rem;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-2);
		padding: 0;
		list-style: none;
	}
</style>
