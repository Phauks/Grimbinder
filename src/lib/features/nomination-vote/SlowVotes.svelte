<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { SlowVotesView } from '#lib/core/sync/slow-votes.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import NominationRow from './NominationRow.svelte';
	import PlanDialog, { type PlanAbout } from './PlanDialog.svelte';
	import SlowPlans from './SlowPlans.svelte';
	import RoomPushToggle from '#lib/features/room/RoomPushToggle.svelte';
	import { slowGamePush } from '#lib/features/room/call-town-push.svelte.ts';

	/**
	 * A slow game's votes on a player's device (plan M198): today's nominations, all open until the
	 * day's time is up, each with the hands so far and this player's own vote to give, take back or plan ahead, then
	 * what they have planned.
	 */
	interface Props {
		player: RoomPlayer;
		view: SlowVotesView;
		/** The game has nights, when the Storyteller may ask a player to choose. */
		nights: boolean;
	}

	let { player, view, nights }: Props = $props();

	const seats = $derived(player.view?.public?.seats ?? []);
	/** This player's seat; someone watching only reads. */
	const mine = $derived(player.view?.me.seatId);
	/** The day's own clock, while it is running. */
	const day = $derived.by(() => {
		const { now, timer } = player.view?.public ?? {};
		return timer?.slow && timer.startedAt !== undefined && now?.kind !== 'night' && !view.over
			? { startedAt: timer.startedAt, endsAt: timer.startedAt + timer.durationMs }
			: undefined;
	});
	const nominees = $derived((day && player.view?.nominate) || []);
	let planning = $state<PlanAbout>();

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
							icon="timer"
							variant="quiet"
							disabled={!day}
							onclick={() =>
								(planning = { kind: 'vote', voteId, nominee, voted, secret: !!hidden })}
							>{t('nomination-vote.plan.button')}</Button
						>
						<Button
							variant={voted ? undefined : 'accent'}
							icon={voted ? 'check' : dead ? 'ghostVote' : 'vote'}
							aria-label={voted ? t('nomination-vote.slow.takeBack') : undefined}
							disabled={!view.mayVote}
							onclick={() => player.slowVote(voteId, !voted)}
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

{#if mine}
	<SlowPlans
		plans={view.plans ?? []}
		votes={view.votes}
		{nameOf}
		{nights}
		onNominate={nominees.length ? () => (planning = { kind: 'nominate' }) : undefined}
		onAnswer={() => (planning = { kind: 'answer' })}
		onDrop={(id) => player.dropPlan(id)}
	/>
	<RoomPushToggle push={slowGamePush} label={t('slow.notify')} />
	{#if planning}
		<PlanDialog
			about={planning}
			{seats}
			{mine}
			{nameOf}
			{nominees}
			day={day ?? { startedAt: 0, endsAt: 0 }}
			hasNeeded={view.needed !== undefined}
			onPlan={(plan) => player.plan(plan)}
			onClose={() => (planning = undefined)}
		/>
	{/if}
{/if}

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
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
		padding: 0 var(--space-2) var(--space-3);
	}
</style>
