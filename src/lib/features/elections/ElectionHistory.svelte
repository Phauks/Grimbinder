<script lang="ts">
	import type { TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { cardName, powerName, roleName, sideOfCard } from './election-words.ts';

	/**
	 * What the table has seen, newest first: each election and its votes, each card enacted, a
	 * veto and a power used, each quest's cards counted, and the last chance. Only what everyone
	 * saw; nobody's secret (a quest shows how many of each card, never who played which).
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
	}

	let { rules, table }: Props = $props();

	const name = (seat: number) => table.names[seat] ?? '';
	const entries = $derived([...table.log].reverse());
	// A quest shows how many fail cards were in it: what the table learns from it.
	const failCards = $derived(
		(rules.election.quests?.cards ?? []).filter((c) => c.fails).map((c) => c.id)
	);
</script>

{#if entries.length === 0}
	<NoneState icon="history" text={t('none.rounds')} fill />
{:else}
	<ol class="history" data-testid="election-history">
		{#each entries as entry, i (i)}
			<li>
				<span class="round">{entry.round}</span>
				{#if entry.kind === 'election'}
					<PlayerBadge name={name(entry.leader)} />
					<span class="arrow">{rules.election.words.partner}</span>
					{#each entry.team as seat (seat)}<PlayerBadge name={name(seat)} />{/each}
					<span class="result"
						>{entry.elected
							? rules.election.words.yes
							: t('elections.failed', {
									yes: entry.votes.filter((v) => v === true).length,
									no: entry.votes.filter((v) => v === false).length
								})}</span
					>
				{:else if entry.kind === 'enacted'}
					<span class="result" data-side={sideOfCard(rules, entry.card)}
						>{entry.forced
							? t('elections.forced', {
									card: cardName(rules, entry.card),
									track: rules.election.words.failTrack
								})
							: cardName(rules, entry.card)}</span
					>
				{:else if entry.kind === 'veto'}
					<span class="result">{t('elections.vetoed')}</span>
				{:else if entry.kind === 'quest'}
					<span>{rules.election.words.round.replace('{number}', String(entry.quest))}</span>
					<span class="result" data-side={sideOfCard(rules, entry.result)}
						>{cardName(rules, entry.result)}
						<small
							>{failCards
								.map((card) =>
									t('elections.cardCount', {
										card: cardName(rules, card),
										count: entry.cards[card] ?? 0
									})
								)
								.join(', ')}</small
						></span
					>
				{:else if entry.kind === 'named'}
					<PlayerBadge name={name(entry.by)} />
					<span>{t('elections.named')}</span>
					<PlayerBadge name={name(entry.target)} />
					<span class="result"
						>{entry.right
							? roleName(rules, rules.election.quests?.lastChance?.target ?? '')
							: t('elections.notRole', {
									role: roleName(rules, rules.election.quests?.lastChance?.target ?? '')
								})}</span
					>
				{:else}
					<PlayerBadge name={name(entry.leader)} />
					<span>{powerName(rules, entry.power)}</span>
					{#if entry.target !== undefined}<PlayerBadge name={name(entry.target)} />{/if}
				{/if}
			</li>
		{/each}
	</ol>
{/if}

<style>
	.history {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		flex-wrap: wrap;
	}
	.round {
		min-width: 1.8em;
		padding: 0.1em 0.5em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 0.85rem;
		text-align: center;
	}
	.arrow {
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	.result {
		margin-inline-start: auto;
		font-size: 0.9rem;
	}
	.result[data-side='good'] {
		color: var(--good-text);
	}
	.result[data-side='evil'] {
		color: var(--evil-text);
	}
</style>
