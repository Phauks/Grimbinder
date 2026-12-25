<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { SlowVotesView } from '#lib/core/sync/slow-votes.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import NominationRow from './NominationRow.svelte';

	/**
	 * A slow game's votes on a player's device (plan M198): today's nominations, all open until the
	 * day's time is up, each with the hands so far and this player's own vote to give or take back.
	 */
	interface Props {
		view: SlowVotesView;
		seats: readonly PublicSeat[];
		/** This player's seat; someone watching only reads. */
		mine?: SeatId;
		onVote: (voteId: string, up: boolean) => void;
	}

	let { view, seats, mine, onVote }: Props = $props();

	const nameOf = (id: SeatId): PlayerName => {
		const seat = seats.find((s) => s.seatId === id);
		if (!seat) return t('player.history.gone');
		return seat.playerName ?? t('common.seat', { number: seat.seatNumber });
	};
	/** A dead player's vote is their ghost vote. */
	const dead = $derived(!!seats.find((s) => s.seatId === mine)?.dead);
</script>

<Collapsible
	title={t(view.over ? 'nomination-vote.slow.closed' : 'nomination-vote.slow.open')}
	count={view.votes.length}
>
	<ol data-testid="slow-votes">
		{#each view.votes as { voteId, nominator, nominee, hands, hidden } (voteId)}
			{@const voted = !!mine && hands.includes(mine)}
			<li>
				<NominationRow
					by={nominator && nameOf(nominator)}
					votes={hidden
						? undefined
						: {
								count: hands.length,
								needed: view.needed,
								voters: hands.map((id) => ({ name: nameOf(id) }))
							}}
					secret={hidden}
				>
					{#snippet who()}<PlayerBadge name={nameOf(nominee)} />{/snippet}
				</NominationRow>
				{#if mine}
					<div class="own">
						<Button
							variant={voted ? undefined : 'accent'}
							icon={voted ? 'check' : dead ? 'ghostVote' : 'vote'}
							aria-label={voted ? t('nomination-vote.slow.takeBack') : undefined}
							disabled={!view.mayVote}
							onclick={() => onVote(voteId, !voted)}
							>{voted
								? t('nomination-vote.slow.voted')
								: t(dead ? 'nomination-vote.ghost' : 'nomination-vote.slow.vote')}</Button
						>
					</div>
				{/if}
			</li>
		{:else}<NoneState as="li" icon="vote" text={t('none.nominations')} />{/each}
	</ol>
</Collapsible>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: var(--border-width) solid var(--border);
	}
	.own {
		display: grid;
		padding: 0 var(--space-2) var(--space-3);
	}
</style>
