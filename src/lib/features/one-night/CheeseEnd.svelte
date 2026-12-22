<script lang="ts">
	import type { DiceTableView } from '#lib/core/one-night/dice-party.ts';
	import { diceOf, type NightRules } from '#lib/core/one-night/rules.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roleCharacter } from './roles.ts';

	/**
	 * The end of a Cheese Thief game, for everyone: every role and die, the Followers marked (who
	 * wins: CheeseResult). On each player's own device, whom each voted for too.
	 */
	interface Props {
		rules: NightRules;
		end: NonNullable<DiceTableView['end']>;
		players: readonly string[];
	}

	let { rules, end, players }: Props = $props();
</script>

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
						character={roleCharacter(rules, end.roles[at])}
						interactive={false}
					/>{#if end.followers.includes(at)}<span class="tag">{diceOf(rules).followers?.one}</span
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
		padding: var(--space-1);
		border-bottom: 1px solid var(--border); /* px-ok: hairline rule */
		text-align: start;
	}
	.cards thead th {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.9rem;
	}
</style>
