<script lang="ts">
	import type { Snippet } from 'svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';

	/**
	 * A player's card in a secret word game: held to see, and drawn in a token's round face so
	 * seeing it moves nothing. Inside, `strong` is the word or role and `.kind` a small line.
	 * On a phone passed round the next player's is a new card, so it is never still held.
	 */
	interface Props {
		label: string;
		children: Snippet;
	}

	let { label, children }: Props = $props();
</script>

{#key label}
	<HoldToSee {label} testid="word-game-card">
		<span class="secret" data-testid="word-game-secret">{@render children()}</span>
	</HoldToSee>
{/key}

<style>
	.secret {
		display: grid;
		place-items: center;
		align-content: center;
		box-sizing: border-box;
		width: calc(10 * var(--u));
		height: calc(10 * var(--u));
		padding: var(--space-3);
		border-radius: 50%;
		background: var(--token-face);
		color: var(--on-token);
		text-align: center;
		overflow-wrap: anywhere;
	}
	.secret :global(strong) {
		font-size: 1.5rem;
		line-height: 1.1;
	}
	.secret :global(.kind) {
		font-size: 0.85rem;
	}
</style>
