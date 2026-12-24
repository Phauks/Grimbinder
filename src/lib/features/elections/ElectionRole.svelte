<script lang="ts">
	import type { SeatView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { cardName, roleName, sideOfRole, teamName } from './election-words.ts';

	/**
	 * A seat's secret, shown only while held: its role, the seats it knows from the start, and
	 * what its powers taught it since. Held, so a neighbour glancing at the phone sees nothing.
	 */
	interface Props {
		rules: ElectionRules;
		names: readonly string[];
		mine: SeatView;
		/** Whose role, named on the button when one device goes round. */
		who?: string;
	}

	let { rules, names, mine, who }: Props = $props();
</script>

<div class="hold">
	<HoldToSee
		label={who ? t('elections.holdOwnRole', { name: who }) : t('elections.holdRole')}
		tapLabel={who ? t('elections.tapOwnRole', { name: who }) : t('elections.tapRole')}
		testid="election-role"
	>
		<div class="role" data-side={sideOfRole(rules, mine.role)} data-testid="election-role-card">
			<span class="kind">{t('elections.youAre')}</span>
			<strong>{roleName(rules, mine.role)}</strong>
			{#each mine.knows as known (known.seat)}
				<span
					><PlayerBadge name={names[known.seat] ?? ''} />
					{'role' in known ? roleName(rules, known.role) : teamName(rules, known.team)}</span
				>
			{:else}
				<span class="kind">{t('elections.knowsNone')}</span>
			{/each}
			{#each mine.learned as fact, i (i)}
				{#if fact.kind === 'team'}
					<span
						><PlayerBadge name={names[fact.seat] ?? ''} />
						{t('elections.learnedTeam', { team: teamName(rules, fact.team) })}</span
					>
				{:else}
					<span
						>{t('elections.learnedTop', {
							cards: fact.cards.map((c) => cardName(rules, c)).join(', ')
						})}</span
					>
				{/if}
			{/each}
		</div>
	</HoldToSee>
</div>

<style>
	/* Small enough that a phone shows it whole, between the ring and the buttons. */
	.hold {
		--hold-size: 6rem;

		display: grid;
		justify-items: center;
	}
	.role {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		align-items: center;
		text-align: center;
		padding: var(--space-3);
	}
	.kind {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	strong {
		font-size: 1.6rem;
	}
	.role[data-side='good'] strong {
		color: var(--good-text);
	}
	.role[data-side='evil'] strong {
		color: var(--evil-text);
	}
</style>
