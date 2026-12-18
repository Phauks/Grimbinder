<script lang="ts">
	import { CARDS, type TwoRoomsTableView } from '#lib/core/two-rooms/two-rooms.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { cardName, predictionName } from './two-rooms-text.ts';

	/**
	 * The end of the game: which team won, then every player's card, room and own result, as
	 * each card wins its own way (cards.json). A card that predicted shows its answer.
	 */
	interface Props {
		table: TwoRoomsTableView;
	}

	let { table }: Props = $props();

	const teamOf = (id: string) => CARDS.find((c) => c.id === id)?.team ?? 'grey';
	const rows = $derived(
		table.names.map((name, seat) => ({
			seat,
			name,
			card: table.cards?.[seat] ?? '',
			room: table.rooms[seat] + 1,
			won: !!table.won?.[seat],
			answer: table.predictions?.[seat]
		}))
	);
</script>

{#if table.winner}
	<p class="who {table.winner}-text" data-testid="two-rooms-winner">
		{t(`two-rooms.wins.${table.winner}`)}
	</p>
{/if}
<table class="results" data-testid="two-rooms-results">
	<tbody>
		{#each rows as row (row.seat)}
			<tr>
				<td><PlayerBadge name={row.name} /></td>
				<td><span class="dot {teamOf(row.card)}"></span>{cardName(row.card)}</td>
				<td class="muted">{t('two-rooms.room', { number: row.room })}</td>
				<td class:muted={!row.won} class:won={row.won}
					>{row.won ? t('two-rooms.won') : t('two-rooms.lost')}</td
				>
			</tr>
		{/each}
	</tbody>
</table>
{#each rows as row (row.seat)}
	{#if row.answer}
		<p class="lead">{t('two-rooms.said', { name: row.name, team: predictionName(row.answer) })}</p>
	{/if}
{/each}

<style>
	.results {
		border-collapse: collapse;
		font-size: 1.05rem;
	}
	.results td {
		padding: var(--space-1) var(--space-2);
		white-space: nowrap;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.won {
		font-weight: 600;
	}
	.dot {
		display: inline-block;
		width: 0.8em;
		height: 0.8em;
		border-radius: 50%;
		margin-inline-end: var(--space-1);
	}
	.blue {
		background: var(--good);
	}
	.red {
		background: var(--evil);
	}
	.grey {
		background: var(--on-surface-muted);
	}
	.blue-text {
		color: var(--good);
	}
	.red-text {
		color: var(--evil);
	}
</style>
