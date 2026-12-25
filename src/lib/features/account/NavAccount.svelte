<script lang="ts">
	import type { Props } from './NavAccountRow.svelte';

	/**
	 * Who is signed in, at the foot of the menu, opening the accounts on this device to switch
	 * between them (Trevor, 2026-12-23: "allow for multiple accounts to be added at the same
	 * time, so users can swap between them"; he picked the foot of the menu). The row downloads
	 * while the session is checked, in the room kept for it, so opening the app doesn't wait for
	 * it and nothing moves when it comes.
	 */
	let props: Props = $props();
</script>

<div class="foot">
	{#await import('./NavAccountRow.svelte') then { default: Row }}<Row {...props} />{/await}
</div>

<style>
	/* The line over the row runs from one edge of the menu to the other, as over the buttons. */
	.foot {
		flex: none;
		/* Counts the line too, or the buttons above move by it as the row comes. */
		min-block-size: calc(var(--tap-target) + var(--space-1) + 1px);
		margin-block-start: var(--space-1);
		margin-inline: calc(-1 * var(--menu-inset));
		padding: var(--space-1) var(--menu-inset) 0;
		border-top: 1px solid var(--border);
	}
</style>
