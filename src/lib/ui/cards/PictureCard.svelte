<script lang="ts">
	import type { TeamTone } from '#lib/core/data/character-type.ts';
	import CardShape from './CardShape.svelte';

	/**
	 * A card with a picture over its name, in its side's colour, as wide as the box it is in. One
	 * with no picture is its name alone. Face down it shows the back's picture, and a name only
	 * where the back has one to say (a pile's).
	 */
	interface Props {
		name: string;
		/** A link, or one of the app's own. */
		picture?: string;
		tone?: TeamTone;
		back?: boolean;
		/** No name on it, where it is too small to read one. */
		unnamed?: boolean;
	}

	let { name, picture, tone, back = false, unnamed = false }: Props = $props();
	/** A picture that couldn't load leaves the name alone. */
	let failed = $state<string>();
	const shown = $derived(picture && picture !== failed ? picture : undefined);
</script>

<CardShape label={name} {back}>
	<span class="print">
		{#if shown}<img
				src={shown}
				alt=""
				draggable="false"
				referrerpolicy="no-referrer"
				onerror={() => (failed = shown)}
			/>{/if}
		{#if !unnamed}<span class="name" class:alone={!shown && !back} data-side={tone}>{name}</span
			>{/if}
	</span>
</CardShape>

<style>
	.print {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		justify-items: center;
	}
	img {
		align-self: center;
		width: 62cqi;
		height: 62cqi;
		max-height: 92%;
		object-fit: contain;
	}
	.name {
		box-sizing: border-box;
		display: grid;
		grid-row: 2;
		place-items: center;
		width: 100%;
		min-height: 28cqi;
		padding: 2cqi 3cqi;
		background: var(--ink);
		forced-color-adjust: none;
		color: var(--card);
		font-family: var(--font-heading);
		font-size: max(0.6rem, 14cqi);
		font-weight: 700;
		line-height: 1.05;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	.name[data-side='good'] {
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.name[data-side='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
	.alone {
		grid-row: 1 / -1;
		font-size: max(0.6rem, 17cqi);
	}
</style>
