<script lang="ts">
	import Icon from './Icon.svelte';
	import type { IconSlot } from './catalogue.ts';

	/**
	 * What stands in for a card's picture when there is none: its icon, lit from below. Fills its
	 * box, which says how tall it is (Home's games, the Workshop's cards).
	 */
	interface Props {
		/** The bare stage without it, while a picture is on its way. */
		icon?: IconSlot;
	}
	let { icon }: Props = $props();
</script>

<span class="stage">
	{#if icon}<span class="icon"><Icon name={icon} /></span>{/if}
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
	.icon {
		display: grid;
		color: var(--heading);
		--icon-size: 58cqh;
	}
</style>
