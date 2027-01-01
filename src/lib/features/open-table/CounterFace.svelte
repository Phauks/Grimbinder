<script lang="ts">
	import Readout from './Readout.svelte';
	import { intl } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * A counter of the open table: its number between a minus and a plus. The whole piece is one
	 * button, so its ends are marked with `data-step` for TableSurface to hear, and the same two
	 * are buttons of their own beside the table (LiveActions).
	 */
	interface Props {
		value: number;
		words: string | undefined;
		/** Its ends are big enough to press. */
		steps: boolean;
	}
	let { value, words, steps }: Props = $props();
</script>

<Readout reads={intl.number(value)} {words} ends={steps}>
	{#snippet start()}<span class="end" data-step="-1"><Icon name="minus" /></span>{/snippet}
	{#snippet end()}<span class="end" data-step="1"><Icon name="add" /></span>{/snippet}
</Readout>

<style>
	.end {
		display: grid;
		place-items: center;
		height: 100%;
		font-size: calc(var(--piece-width) * 0.12);
		cursor: pointer;
	}
	.end:hover {
		background: var(--piece-hover);
	}
</style>
