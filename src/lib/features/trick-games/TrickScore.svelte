<script lang="ts">
	import type { TrickTableView } from '#lib/core/trick-games/party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/** Each player's tricks this round and points so far, with what the last round added. */
	let { table }: { table: TrickTableView } = $props();
	const counted = $derived(table.phase === 'round' || table.phase === 'done');
	const signed = (points: number) => (points > 0 ? `+${points}` : `${points}`);
</script>

<table data-testid="trick-points">
	<thead>
		<tr>
			<th scope="col">{t('trick-games.player')}</th>
			<th scope="col">{t('trick-games.tricksHead')}</th>
			<th scope="col">{t('trick-games.points')}</th>
			<!-- Always there, so a round counted moves no column. -->
			<td class="added"></td>
		</tr>
	</thead>
	<tbody>
		{#each table.players as player, seat (seat)}
			<tr>
				<th scope="row"><PlayerBadge name={player} /></th>
				<td>{table.taken[seat]}</td>
				<td class="total">{table.points[seat]}</td>
				<td class="added">{counted ? signed(table.added[seat]) : ''}</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	table {
		width: 100%;
		max-width: 28rem;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.15rem var(--space-1);
		text-align: end;
	}
	th {
		font-weight: var(--text-weight);
	}
	th:first-child {
		text-align: start;
	}
	thead th {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.total {
		font-weight: 700;
	}
	.added {
		width: 3ch;
		color: var(--accent);
	}
</style>
