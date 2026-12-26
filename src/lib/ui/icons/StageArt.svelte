<script lang="ts">
	import Icon from './Icon.svelte';
	import type { IconSlot } from './catalogue.ts';

	/**
	 * The picture on a card for a game or anything else without one of its own: up to three of
	 * its characters, the middle one largest, or its icon, lit from below. Fills its box, which
	 * says how tall it is (Home's games, the Workshop's cards).
	 */
	interface Props {
		pictures?: readonly string[];
		/** Shown when there are no pictures; the bare stage without it. */
		icon?: IconSlot;
	}
	let { pictures = [], icon }: Props = $props();
</script>

<span class="stage">
	{#each pictures as src, i (src)}
		<img {src} alt="" class:middle={i === 1 || pictures.length === 1} draggable="false" />
	{:else}
		{#if icon}<span class="icon"><Icon name={icon} /></span>{/if}
	{/each}
</span>

<style>
	.stage {
		container-type: size;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		background:
			radial-gradient(ellipse at 50% 110%, var(--stage-light), transparent 70%), var(--surface);
	}
	img {
		/* As tall as the box allows, but never so wide that three run past its sides. */
		--side: min(47cqh, 27cqw);
		width: var(--side);
		height: var(--side);
		margin-inline: calc(-0.08 * var(--side));
		object-fit: contain;
	}
	img.middle {
		z-index: var(--z-above);
		--side: min(69cqh, 40cqw);
	}
	.icon {
		display: grid;
		color: var(--heading);
		--icon-size: 58cqh;
	}
</style>
