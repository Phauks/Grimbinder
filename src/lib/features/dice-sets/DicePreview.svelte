<script lang="ts">
	import type { DiceDesign } from '#lib/core/dice-sets/dice-set-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { dicePicture } from './dice-picture.ts';

	/** Six dice of a design, as they lie on the table; a plain icon where a device can't draw them. */
	let { design }: { design: DiceDesign } = $props();

	let picture = $state<string>();
	$effect(() => {
		let gone = false;
		dicePicture(design).then(
			(drawn) => {
				if (!gone) picture = drawn;
			},
			() => {
				if (!gone) picture = undefined;
			}
		);
		return () => (gone = true);
	});
</script>

<div class="dice" data-testid="dice-preview" data-drawn={picture ? true : undefined}>
	{#if picture}<img src={picture} alt={t('dice-sets.preview')} />{:else}<Icon name="roll" />{/if}
</div>

<style>
	.dice {
		display: grid;
		place-items: center;
		inline-size: 100%;
		aspect-ratio: 3 / 2;
		color: var(--on-surface-muted);
		font-size: 3rem;
	}
	img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: contain;
	}
</style>
