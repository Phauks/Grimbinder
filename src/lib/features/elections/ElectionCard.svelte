<script lang="ts">
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { cardName, sideOfCard } from './election-words.ts';

	/**
	 * A policy or quest card in a player's hand, in its side's colour: a button to choose it, or
	 * only the card to look at when `onclick` is left out.
	 */
	interface Props {
		rules: ElectionRules;
		card: string;
		pressed?: boolean;
		disabled?: boolean;
		onclick?: () => void;
		testid?: string;
	}
	let { rules, card, pressed = false, disabled = false, onclick, testid }: Props = $props();
</script>

<svelte:element
	this={onclick ? 'button' : 'span'}
	class="card"
	class:pressed
	type={onclick ? 'button' : undefined}
	data-side={sideOfCard(rules, card)}
	aria-pressed={onclick ? pressed : undefined}
	disabled={onclick ? disabled : undefined}
	{onclick}
	role={onclick ? undefined : 'img'}
	aria-label={onclick ? undefined : cardName(rules, card)}
	data-testid={testid}><span>{cardName(rules, card)}</span></svelte:element
>

<style>
	.card {
		flex: 0 1 6rem;
		box-sizing: border-box;
		padding: var(--space-2);
		aspect-ratio: 3 / 4;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-md);
		border: none;
		font: inherit;
		font-weight: 600;
		text-align: center;
		cursor: pointer;
	}
	.card[data-side='good'] {
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.card[data-side='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
	.card:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
	.pressed {
		outline: 0.2rem solid var(--accent);
		outline-offset: 0.15rem;
	}
</style>
