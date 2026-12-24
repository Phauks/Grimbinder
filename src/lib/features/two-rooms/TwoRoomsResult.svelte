<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import { cardOf, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
	import type { TwoRoomsTableView } from '#lib/core/two-rooms/two-rooms.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { cardName, sideName } from './rooms-text.ts';

	/**
	 * The end of the game: every player's card, room and own result, as each card wins its own
	 * way (the game's file). A card that predicted shows its answer.
	 */
	interface Props {
		rules: RoomsRules;
		table: TwoRoomsTableView;
	}

	let { rules, table }: Props = $props();

	const toneOf = (id: string) => teamTone(cardOf(rules, id)?.alignment, rules) ?? 'neutral';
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

<table class="results" data-testid="two-rooms-results">
	<tbody>
		{#each rows as row (row.seat)}
			<tr>
				<td><PlayerBadge name={row.name} /></td>
				<td><span class="dot" data-team={toneOf(row.card)}></span>{cardName(rules, row.card)}</td>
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
		<p class="lead">{t('two-rooms.said', { name: row.name, team: sideName(rules, row.answer) })}</p>
	{/if}
{/each}

<style>
	.results {
		width: 100%;
		border-collapse: collapse;
	}
	.results td {
		padding: var(--space-1);
		border-bottom: 1px solid var(--border); /* px-ok: hairline rule */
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
	.dot[data-team='good'] {
		background: var(--good);
		forced-color-adjust: none;
	}
	.dot[data-team='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
	}
	.dot[data-team^='team-'] {
		background: var(--team);
		forced-color-adjust: none;
	}
	.dot[data-team='neutral'] {
		background: var(--on-surface-muted);
	}
</style>
