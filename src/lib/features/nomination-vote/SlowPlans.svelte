<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { SlowPlanView } from '#lib/core/sync/slow-plans.ts';
	import type { SlowVotesView } from '#lib/core/sync/slow-votes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { planLine } from './plan-words.ts';

	/**
	 * What this player planned ahead in a slow game (plan M198), on nobody else's device: each
	 * plan, how it went once its moment came, and the two that start here rather than on a vote.
	 */
	interface Props {
		plans: readonly SlowPlanView[];
		votes: SlowVotesView['votes'];
		nameOf: (id: SeatId) => PlayerName;
		/** Left out while there is nobody to nominate. */
		onNominate?: () => void;
		/** Whether the game has nights to plan an answer for. */
		nights: boolean;
		onAnswer: () => void;
		onDrop: (id: string) => void;
	}

	let { plans, votes, nameOf, onNominate, nights, onAnswer, onDrop }: Props = $props();

	const LINES = {
		vote: 'nomination-vote.plan.line.vote',
		'take-back': 'nomination-vote.plan.line.takeBack',
		nominate: 'nomination-vote.plan.line.nominate',
		answer: 'nomination-vote.plan.line.answer'
	} as const;

	/** The players a plan is about. */
	function whom(plan: SlowPlanView): readonly SeatId[] {
		if (plan.does === 'answer') return plan.seats;
		if (plan.does === 'nominate') return [plan.nominee];
		const vote = votes.find((v) => v.voteId === plan.voteId);
		return vote ? [vote.nominee] : [];
	}
</script>

<Collapsible title={t('nomination-vote.plan.title')} count={plans.length}>
	<ol data-testid="slow-plans">
		{#each plans as plan (plan.id)}
			{@const about = whom(plan)}
			<li data-done={plan.done}>
				<span class="did"
					>{t(LINES[plan.does])}
					{#each about as id (id)}<PlayerBadge name={nameOf(id)} />{/each}</span
				>
				<span class="when"
					>{plan.done ? t(`nomination-vote.plan.done.${plan.done}`) : planLine(plan)}
					{#if !plan.done && 'onlyIf' in plan && plan.onlyIf?.kind === 'voted'}<PlayerBadge
							name={nameOf(plan.onlyIf.seatId)}
						/>{/if}</span
				>
				<span class="remove"
					><IconButton
						icon="close"
						label={t('nomination-vote.plan.remove')}
						onclick={() => onDrop(plan.id)}
					/></span
				>
			</li>
		{:else}<NoneState as="li" icon="timer" text={t('none.plans')} />{/each}
	</ol>
	<div class="add">
		<Button icon="nominator" disabled={!onNominate} onclick={onNominate}
			>{t('nomination-vote.plan.nominate')}</Button
		>
		{#if nights}<Button icon="night" onclick={onAnswer}>{t('nomination-vote.plan.answer')}</Button
			>{/if}
	</div>
	<p>{t('nomination-vote.plan.note')}</p>
</Collapsible>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		padding: var(--space-3) var(--space-2);
		color: var(--on-surface-muted);
	}
	li + li {
		border-top: var(--border-width) solid var(--border);
	}
	.did {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		color: var(--on-surface);
	}
	.when {
		grid-column: 1;
	}
	.remove {
		grid-row: 1 / 3;
		grid-column: 2;
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: var(--space-2);
	}
	.add > :global(*) {
		flex: 1 1 auto;
	}
	p {
		margin: 0;
		padding: var(--space-2);
		color: var(--on-surface-muted);
	}
</style>
