<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/** Each player's points so far, with what this round added. */
	interface Props {
		players: readonly string[];
		points: readonly number[];
		added: readonly number[];
		testid: string;
	}

	let { players, points, added, testid }: Props = $props();
</script>

<table class="score" data-testid={testid}>
	<caption>{t('word-games.points')}</caption>
	<tbody>
		{#each players as player, seat (seat)}
			<tr>
				<td><PlayerBadge name={player} /></td>
				<td class="add">{added[seat] ? `+${added[seat]}` : ''}</td>
				<td class="total">{points[seat]}</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.score {
		border-collapse: collapse;
		font-size: 1.2rem;
	}
	caption {
		text-align: start;
		color: var(--on-surface-muted);
		padding-bottom: var(--space-1);
	}
	td {
		padding: var(--space-1) var(--space-2);
	}
	.add {
		color: var(--accent);
		text-align: end;
	}
	.total {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
</style>
