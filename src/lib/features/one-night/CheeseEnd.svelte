<script lang="ts">
	import type { CheeseTableView } from '#lib/core/one-night/cheese-party.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roleCharacter } from './roles.ts';

	/**
	 * The end of a Cheese Thief game, for everyone: who got the most votes, who wins, and every
	 * role and die, the Followers marked. On each player's own device, whom each voted for too.
	 */
	interface Props {
		end: NonNullable<CheeseTableView['end']>;
		players: readonly string[];
	}

	let { end, players }: Props = $props();
	const names = (seats: readonly number[]) => seats.map((s) => players[s] ?? '').join(', ');
</script>

<p class="lead" data-testid="most-voted">{t('one-night.mostVoted', { names: names(end.most) })}</p>
<p class="who" data-testid="sides">{t(`one-night.cheese.${end.result.side}`)}</p>
<table class="cards" data-testid="every-card">
	<caption class="visually-hidden">{t('one-night.everyCard')}</caption>
	<thead>
		<tr>
			<th scope="col"><span class="visually-hidden">{t('word-games.players')}</span></th>
			<th scope="col"><span class="visually-hidden">{t('one-night.roles')}</span></th>
			<th scope="col">{t('one-night.dice')}</th>
			{#if end.votes}<th scope="col">{t('one-night.votedFor')}</th>{/if}
			<th scope="col">{t('one-night.won')}</th>
		</tr>
	</thead>
	<tbody>
		{#each players as player, at (at)}
			<tr>
				<th scope="row"><PlayerBadge name={player} /></th>
				<td
					><CharacterPiece
						template="badge"
						character={roleCharacter('cheese-thief', end.roles[at])}
						interactive={false}
					/>{#if end.followers.includes(at)}<span class="tag">{t('one-night.followerTag')}</span
						>{/if}</td
				>
				<td>{end.dice[at].join(', ')}</td>
				{#if end.votes}
					{@const vote = end.votes[at]}
					<td class="muted">{vote === undefined || vote === null ? '' : players[vote]}</td>
				{/if}
				<td
					>{#if end.result.winners.includes(at)}<span class="won" data-testid="winner"
							><Icon name="check" /><span class="visually-hidden">{t('one-night.won')}</span></span
						>{/if}</td
				>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.tag,
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.tag {
		margin-inline-start: var(--space-2);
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
	.cards thead th {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.9rem;
	}
</style>
