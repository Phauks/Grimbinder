<script lang="ts">
	import { isCountryFlag } from '#lib/core/profile/country-flags.ts';
	import { nameFlags, type ShownFlags } from '#lib/core/profile/flags.ts';

	/**
	 * The flags someone shows beside their name (Trevor, 2026-12-23), after it, in the same line;
	 * nothing for someone with none, or whose flag is a ring round their picture (`FlagRing`).
	 * The drawings download the first time a flag shows, into room kept for them.
	 */
	let { flags }: { flags?: ShownFlags } = $props();
	const shown = $derived(nameFlags(flags));
</script>

{#if shown.length}<span class="flags" data-testid="name-flags"
		>{#each shown as id (id)}<span class="room" class:country={isCountryFlag(id)}
				>{#await import('./Flag.svelte') then { default: Flag }}<Flag {id} />{/await}</span
			>{/each}</span
	>{/if}

<style>
	.flags {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.3em;
	}
	/* One flag's box, as `Flag.svelte` sizes it, so the name never moves when it arrives. */
	.room {
		display: inline-flex;
		flex: none;
		height: var(--flag-size, 0.8em);
		aspect-ratio: 3 / 2;
	}
	.country {
		aspect-ratio: 4 / 3;
	}
</style>
