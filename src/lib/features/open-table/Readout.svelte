<script lang="ts">
	import type { Snippet } from 'svelte';

	/** What a counter or a clock reads, as big as fits, over its name, with a part at each end. */
	interface Props {
		reads: string;
		words: string | undefined;
		/** Its time is up. */
		over?: boolean;
		/** Whether its ends are shown; their room stays either way. */
		ends?: boolean;
		start?: Snippet;
		end?: Snippet;
	}
	let { reads, words, over = false, ends = false, start, end }: Props = $props();

	/** Of the piece's width: the room for it, and how big one line may be. */
	const room = $derived(start ? 0.48 : 0.84);
	const size = $derived(Math.min(words ? 0.22 : 0.27, room / (Math.max(reads.length, 1) * 0.6)));
</script>

<span class="readout" data-ends={!!start || undefined} data-over={over || undefined}>
	{#if start}<span class="side"
			>{#if ends}{@render start()}{/if}</span
		>{/if}
	<span class="middle">
		<span class="reads" style:--reads={size}>{reads}</span>
		{#if words}<span class="name">{words}</span>{/if}
	</span>
	{#if end}<span class="side"
			>{#if ends}{@render end()}{/if}</span
		>{/if}
</span>

<style>
	.readout {
		display: grid;
		width: 100%;
		height: 100%;
		align-items: center;
	}
	.readout[data-ends] {
		grid-template-columns: 1fr 2fr 1fr;
	}
	.side {
		height: 100%;
	}
	.middle {
		display: grid;
		min-width: 0;
		justify-items: center;
	}
	.reads {
		font-size: calc(var(--piece-width) * var(--reads));
		font-variant-numeric: tabular-nums;
		line-height: 1;
		white-space: nowrap;
	}
	.name {
		max-width: 100%;
		overflow: hidden;
		font-size: calc(var(--piece-width) * 0.08);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	[data-over] .reads {
		animation: over 1s steps(2, jump-none) infinite;
	}
	:root[data-motion-off] [data-over] .reads {
		animation: none;
		text-decoration: underline;
	}
	@keyframes over {
		to {
			opacity: 0.25;
		}
	}
</style>
