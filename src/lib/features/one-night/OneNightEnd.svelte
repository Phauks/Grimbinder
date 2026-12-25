<script lang="ts">
	import { cardRole } from '#lib/core/one-night/cards.ts';
	import type { CardTableView } from '#lib/core/one-night/cards-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { placeName } from './learned-lines.ts';
	import { roleCharacter, roleName } from './roles.ts';

	/**
	 * The end of a one night game, for everyone: every card at the end of the night, a moved
	 * one with what it was dealt as (who died and who wins: OneNightResult). On each player's own
	 * device, whom each player voted for too.
	 */
	interface Props {
		rules: NightRules;
		end: NonNullable<CardTableView['end']>;
		players: readonly string[];
	}

	let { rules, end, players }: Props = $props();
	const isCentre = (at: number) => at >= players.length;
</script>

<table class="cards" data-testid="every-card">
	<caption class="visually-hidden">{t('one-night.everyCard')}</caption>
	<thead>
		<tr>
			<th scope="col"><span class="visually-hidden">{t('word-games.players')}</span></th>
			<th scope="col">{t('one-night.now')}</th>
			{#if end.votes}<th scope="col">{t('one-night.votedFor')}</th>{/if}
			<th scope="col">{t('one-night.won')}</th>
		</tr>
	</thead>
	<tbody>
		{#each end.dealt as card, at (at)}
			{@const now = cardRole(end.dawn[at])}
			<tr>
				<th scope="row">
					{#if isCentre(at)}{placeName(players, at)}{:else}<PlayerBadge name={players[at]} />{/if}
				</th>
				<td
					><CharacterPiece
						template="badge"
						character={roleCharacter(rules, now)}
						interactive={false}
					/>{#if card.role !== now}<span class="dealt"
							>{t('one-night.dealtAs', { role: roleName(rules, card.role) })}</span
						>{/if}</td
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
	.dealt {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
