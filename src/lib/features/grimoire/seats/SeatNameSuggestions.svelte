<!--
	The room's phones' names while a seat's name is edited, laid over the top of the seat
	sheet so nothing moves (the sheet's body is positioned for it).
-->
<script lang="ts">
	import SideScrollbar from '#lib/ui/primitives/SideScrollbar.svelte';
	import type { SeatNameEdit } from '#lib/features/grimoire/seats/seat-name-edit.svelte.ts';

	let { edit }: { edit: SeatNameEdit } = $props();
	let row = $state<HTMLElement>();
</script>

{#if edit.editing && edit.suggestions.length > 0}
	<div class="suggestions">
		<div class="row" aria-label="Name suggestions" role="group" bind:this={row}>
			{#each edit.suggestions as name (name)}
				<!-- Pressing a name keeps focus in the field, so it is not saved half-typed. -->
				<button
					type="button"
					class="chip"
					onpointerdown={(event) => event.preventDefault()}
					onclick={() => edit.finish(name)}>{name}</button
				>
			{/each}
		</div>
		<SideScrollbar {row} label="Name suggestions" />
	</div>
{/if}

<style>
	.suggestions {
		position: absolute;
		inset: 0 0 auto;
		z-index: var(--z-above-2);
		/* Half over its lower edge, clear of the names. */
		--bar-bottom: calc(-0.375 * var(--u));
		background: var(--surface);
		box-shadow: 0 6px 8px -6px rgb(0 0 0 / 0.4); /* colour-ok: a shadow is darkness, not a theme colour */
	}
	.row {
		display: flex;
		gap: var(--space-1);
		padding: var(--space-1) 0;
		overflow-x: auto;
		/* A finger swipes it; a mouse has SideScrollbar on its lower edge. */
		scrollbar-width: none;
	}
	.chip {
		flex: none;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: transparent;
		color: inherit;
		font-family: var(--font-player);
		cursor: pointer;
	}
</style>
