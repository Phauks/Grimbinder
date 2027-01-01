<script lang="ts">
	import { suitOf, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { cardRank, suitBy, suitIcon } from './trick-words.ts';

	/** The suit each player has shown everyone, and the cards of it they still hold. */
	interface Props {
		rules: TrickRules;
		players: readonly string[];
		shown: readonly (readonly string[])[];
	}

	let { rules, players, shown }: Props = $props();
</script>

<table data-testid="trick-shown">
	<caption>{t('trick-games.onShow')}</caption>
	<tbody>
		{#each players as player, seat (seat)}
			{@const cards = shown[seat]}
			<tr>
				<th scope="row">{player}</th>
				<td
					>{#if cards.length}<span role="img" aria-label={suitBy(rules, suitOf(cards[0]))?.many}
							>{suitIcon(rules, suitOf(cards[0]))}</span
						>
						{cards.map((card) => cardRank(rules, card)).join(' ')}{:else}<NoneState
							inline
						/>{/if}</td
				>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	table {
		border-spacing: 0 var(--space-1);
		text-align: start;
	}
	caption {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		text-align: start;
	}
	th {
		padding-inline-end: var(--space-3);
		font-weight: var(--text-weight);
		text-align: start;
		overflow-wrap: anywhere;
	}
</style>
