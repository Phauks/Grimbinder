<script lang="ts">
	import { nameFlags, type ShownFlags } from '#lib/core/profile/flags.ts';
	import Flag from './Flag.svelte';

	/**
	 * The flags someone shows beside their name (Trevor, 2026-12-23), after it, in the same line;
	 * nothing for someone with none, or whose flag is a ring round their picture (`FlagRing`).
	 */
	let { flags }: { flags?: ShownFlags } = $props();
	const shown = $derived(nameFlags(flags));
</script>

{#if shown.length}<span class="flags" data-testid="name-flags"
		>{#each shown as id (id)}<Flag {id} />{/each}</span
	>{/if}

<style>
	.flags {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.3em;
	}
</style>
