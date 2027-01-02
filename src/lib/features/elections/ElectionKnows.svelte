<script lang="ts">
	import type { SeatView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { cardName, roleName, sideOfRole, teamName } from './election-words.ts';

	/**
	 * What a seat knows, while its role is held up: its role in words, the seats it knew from the
	 * start, and what its powers taught it since.
	 */
	interface Props {
		rules: ElectionRules;
		names: readonly string[];
		mine: SeatView;
	}

	let { rules, names, mine }: Props = $props();
</script>

<div class="knows" {@attach moreGlow} data-testid="election-role-card">
	<p>
		{t('elections.youAre')}
		<strong data-side={sideOfRole(rules, mine.role)}>{roleName(rules, mine.role)}</strong>
	</p>
	<p>
		{#each mine.knows as known (known.seat)}
			<span
				><PlayerBadge name={names[known.seat] ?? ''} />
				{'role' in known ? roleName(rules, known.role) : teamName(rules, known.team)}</span
			>
		{:else}
			<span class="none">{t('elections.knowsNone')}</span>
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
	</p>
</div>

<style>
	.knows {
		display: grid;
		align-content: safe center;
		gap: var(--space-2);
		height: 100%;
		overflow-y: auto;
	}
	p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	p:first-child {
		gap: var(--space-2);
	}
	.none {
		color: var(--on-surface-muted);
	}
	strong {
		font-size: 1.25rem;
	}
	strong[data-side='good'] {
		color: var(--good-text);
	}
	strong[data-side='evil'] {
		color: var(--evil-text);
	}
</style>
