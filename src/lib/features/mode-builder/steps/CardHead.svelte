<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { cardLabel, isFixed, isGameCard, problemsOn, removeCard } from './steps.ts';

	/**
	 * The header band of a rule's card: its name, how many entries and problems it has, and taking
	 * it away. In a mode that goes back to its game's own rule; a rule every game must have stays.
	 */
	interface Props {
		designer: Designer;
		card: string;
		/** How many entries a list holds. */
		count?: number;
	}
	let { designer, card, count }: Props = $props();

	const name = $derived(cardLabel(card));
	const problems = $derived(problemsOn(designer, card));
	const game = $derived(isGameCard(card) ? designer.baseGame?.name : undefined);
</script>

<div class="head">
	<span class="name">{name}</span>
	{#if count !== undefined}<CountBadge {count} />{/if}
	{#if problems > 0}<CountBadge count={problems} warn />{/if}
	{#if !isFixed(designer, card)}
		<span class="end">
			{#if game}
				<IconButton
					icon="undo"
					label={t('modes.designer.backToGame', { part: name, game })}
					onclick={() => removeCard(designer, card)}
				/>
			{:else}
				<DeleteButton
					label={t('modes.designer.removeCard', { part: name })}
					onclick={() => removeCard(designer, card)}
				/>
			{/if}
		</span>
	{/if}
</div>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	.name {
		overflow-wrap: anywhere;
	}
	.end {
		display: inline-flex;
		margin-inline-start: auto;
	}
</style>
