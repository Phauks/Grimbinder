<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * What a player's card says, in a token's round face: held to see in play (`SecretCard`), and
	 * drawn smaller in the Game designer. The host may set its size (`--card-face`) and text
	 * (`--card-face-text`).
	 */
	interface Props {
		children: Snippet;
		testid?: string;
	}

	let { children, testid }: Props = $props();
</script>

<span class="face" data-testid={testid}>{@render children()}</span>

<style>
	.face {
		display: grid;
		place-items: center;
		align-content: center;
		box-sizing: border-box;
		width: var(--card-face, calc(10 * var(--u)));
		aspect-ratio: 1;
		padding: var(--space-3);
		border-radius: 50%;
		background: var(--token-face);
		color: var(--on-token);
		font-size: var(--card-face-text, 1rem);
		text-align: center;
		overflow-wrap: anywhere;
	}
	.face :global(strong) {
		font-size: 1.5em;
		line-height: 1.1;
	}
	.face :global(.kind) {
		font-size: 0.85em;
	}
</style>
