<script lang="ts">
	import { cardRole } from '#lib/core/one-night/one-night.ts';
	import type { OneNightTableView } from '#lib/core/one-night/one-night-party.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { placeName } from './learned-lines.ts';
	import { roleCharacter, roleName } from './roles.ts';

	/**
	 * The end of a One Night game, for everyone: who died, who wins, and every card as dealt
	 * and at the end of the night, the moved ones bold. On each player's own device, whom each
	 * player voted for too.
	 */
	interface Props {
		end: NonNullable<OneNightTableView['end']>;
		players: readonly string[];
	}

	let { end, players }: Props = $props();
	const names = (seats: readonly number[]) => seats.map((s) => players[s] ?? '').join(', ');
	const sides = $derived<string[]>(
		end.result.sides.length
			? end.result.sides.map((side) => t(`one-night.side.${side}`))
			: [t('one-night.side.none')]
	);
	const isCentre = (at: number) => at >= players.length;
</script>

<p class="lead" data-testid="died">
	{end.dead.length ? t('one-night.died', { names: names(end.dead) }) : t('one-night.noneDied')}
</p>
<div class="sides" data-testid="sides">
	{#each sides as side (side)}<p class="who">{side}</p>{/each}
</div>
<table class="cards" data-testid="every-card">
	<caption class="visually-hidden">{t('one-night.everyCard')}</caption>
	<thead>
		<tr>
			<th scope="col"><span class="visually-hidden">{t('word-games.players')}</span></th>
			<th scope="col">{t('one-night.dealt')}</th>
			<th scope="col">{t('one-night.now')}</th>
			{#if end.votes}<th scope="col">{t('one-night.votedFor')}</th>{/if}
			<th scope="col">{t('one-night.won')}</th>
		</tr>
	</thead>
	<tbody>
		{#each end.dealt as card, at (at)}
			{@const now = cardRole(end.dawn[at])}
			<tr class:moved={card.role !== end.dawn[at].role} class:dead={end.dead.includes(at)}>
				<th scope="row">
					{#if isCentre(at)}{placeName(players, at)}{:else}<PlayerBadge name={players[at]} />{/if}
				</th>
				<td class="muted">{roleName(card.role)}</td>
				<td
					><CharacterPiece
						template="badge"
						character={roleCharacter('one-night', now)}
						interactive={false}
					/></td
				>
				{#if end.votes}
					{@const vote = end.votes[at]}
					<td class="muted">{vote === undefined || vote === null ? '' : players[vote]}</td>
				{/if}
				<td
					>{#if !isCentre(at) && end.result.winners.includes(at)}<span
							class="won"
							data-testid="winner"
							><Icon name="check" /><span class="visually-hidden">{t('one-night.won')}</span></span
						>{/if}</td
				>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.sides {
		display: grid;
		gap: var(--space-1);
	}
	.cards {
		width: 100%;
		border-collapse: collapse;
	}
	.cards th,
	.cards td {
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--border); /* px-ok: hairline rule */
		text-align: start;
	}
	.cards tbody th {
		white-space: nowrap;
	}
	.cards thead th {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.9rem;
	}
	.cards .muted {
		color: var(--on-surface-muted);
	}
	.cards tr.moved td:nth-child(3) {
		font-weight: 700;
	}
</style>
