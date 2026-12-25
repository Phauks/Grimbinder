<script lang="ts">
	import type { CategoryTotal } from '#lib/core/workshop/workshop-categories.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import { workshopList } from './workshop-list.svelte.ts';
	import { sinceText } from './workshop-text.ts';

	/**
	 * One level of the Workshop's categories: a card for each, with its name, when an item in it
	 * last changed and how many it holds. The cards show while the items load, their numbers
	 * after.
	 */
	interface Props {
		label: string;
		cards: readonly { href: string; icon: IconSlot; name: string; total: CategoryTotal }[];
	}
	let { label, cards }: Props = $props();

	const waiting = $derived(workshopList.status !== 'ready' && workshopList.status !== 'failed');

	function line(total: CategoryTotal): string {
		if (workshopList.status === 'failed') return workshopList.error;
		return total.updated === undefined
			? t('common.none')
			: t('workshop.categories.updated', { when: sinceText(total.updated) });
	}
</script>

<ul class="cards" aria-label={label} aria-busy={waiting} data-testid="workshop-categories">
	{#each cards as card (card.href)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves href -->
			<a class="card" href={card.href}>
				<span class="icon"><Icon name={card.icon} /></span>
				<span class="name">{card.name}</span>
				<span class="line"
					>{#if waiting}<Placeholder width="9rem" />{:else}{line(card.total)}{/if}</span
				>
				<span class="count">
					{#if waiting}<Placeholder
							width="1.2rem"
						/>{:else if workshopList.status === 'ready'}{intl.number(card.total.count)}{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		column-gap: var(--space-3);
		align-items: center;
		min-height: var(--tap-target);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: inherit;
		text-decoration: none;
	}
	.card:hover {
		background: var(--surface-hover);
	}
	.icon {
		grid-row: span 2;
		font-size: 1.4em;
		color: var(--heading);
	}
	.name {
		grid-column: 2;
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.line {
		grid-column: 2;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.name,
	.line {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.count {
		grid-column: 3;
		grid-row: 1 / span 2;
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
