<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';

	/**
	 * A player's secret card on a phone passed round: held to see, drawn in a token's round face
	 * so seeing it moves nothing. The next player's is a new card, so it is never still held.
	 */
	interface Props {
		name: string;
		/** What the card says, inside the token face. */
		children: Snippet;
	}

	let { name, children }: Props = $props();
</script>

{#key name}
	<HoldToSee label={t('word-games.holdToSee', { name })} testid="word-game-card">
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
