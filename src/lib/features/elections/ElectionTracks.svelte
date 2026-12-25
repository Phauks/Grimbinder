<script lang="ts">
	import type { TableView } from '#lib/core/elections/game.ts';
	import { cardsOf, roleOf, trackPowers, type ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { cardName, powerName, questsName, sideOfCard, teamName } from './election-words.ts';

	/**
	 * The board's tracks, as on the table (Trevor, 2026-12-18, picked "A: on the board"): each
	 * card's track with its spaces filled, the power each empty space gives at this table size,
	 * the fail track's pips and the deck; or each quest with its team size, and its result once
	 * played. Everyone sees it, so it holds only what the table does.
	 */
	interface Props {
		rules: ElectionRules;
		table: Pick<TableView, 'quests' | 'enacted' | 'failed' | 'deck' | 'discard'>;
		/** How many play: some tracks' powers go by it. */
		players: number;
		/** Side by side rather than one over the other, where there is more width than height. */
		beside?: boolean;
	}

	let { rules, table, players, beside = false }: Props = $props();

	const veto = $derived(rules.election.policies?.veto);
	const elected = $derived(rules.election.policies?.electedWin);
	const questsPlayed = $derived(table.quests.filter((q) => q.result).length);
	const failLimit = $derived(rules.election.failLimit);
	const electedWarn = $derived(
		elected && (table.enacted[elected.card] ?? 0) >= elected.from
			? t('elections.electedWarn', {
					role: roleOf(rules, elected.role)?.one ?? elected.role,
					partner: rules.election.words.partner
				})
			: ''
	);
</script>

<div class="tracks" data-beside={beside || undefined} data-testid="election-tracks">
	{#if table.quests.length}
		<div class="track" data-testid="election-quests">
			<span class="name">{questsName(rules)}</span>
			<div class="slots" style:--slots={table.quests.length}>
				{#each table.quests as quest, i (i)}
					<span
						class="slot quest"
						data-filled={quest.result ? true : undefined}
						data-side={quest.result ? sideOfCard(rules, quest.result) : undefined}
						data-next={i === questsPlayed || undefined}
						data-testid="election-quest-{i}"
					>
						{#if quest.result}
							<span class="face">{cardName(rules, quest.result)}</span>
						{:else}
							<span class="size">{quest.size}</span>
							{#if quest.fails > 1}<small
									>{t('elections.failsNeeded', { count: quest.fails })}</small
								>{/if}
						{/if}
					</span>
				{/each}
			</div>
		</div>
	{/if}
	{#each rules.election.policies?.tracks ?? [] as track (track.card)}
		{@const filled = table.enacted[track.card] ?? 0}
		{@const powers = trackPowers(rules, track.card, players)}
		{@const team = cardsOf(rules).find((c) => c.id === track.card)?.alignment ?? ''}
		<div
			class="track"
			data-side={sideOfCard(rules, track.card)}
			data-testid="election-track-{track.card}"
		>
			<span class="name">{cardName(rules, track.card)}</span>
			<div class="slots" style:--slots={track.length}>
				{#each powers as power, i (i)}
					<span
						class="slot"
						data-filled={i < filled || undefined}
						data-side={i < filled ? sideOfCard(rules, track.card) : undefined}
						data-next={i === filled || undefined}
					>
						{#if i < filled}
							<span class="face">{cardName(rules, track.card)}</span>
						{:else if i === track.length - 1}
							{t('elections.wins', { team: teamName(rules, team) })}
						{:else}
							{power ? powerName(rules, power) : ''}
							{#if veto && veto.card === track.card && i === veto.from - 1}
								<small>{t('elections.vetoOpens')}</small>
							{/if}
						{/if}
					</span>
				{/each}
			</div>
		</div>
	{/each}
	<div class="foot">
		<span class="fails" data-testid="election-fails">
			{rules.election.words.failTrack}
			{#each Array.from({ length: failLimit }, (_, i) => i) as i (i)}
				<span class="pip" data-on={i < table.failed || undefined}></span>
			{/each}
		</span>
		{#if rules.election.policies}
			<!-- Kept in place while it has no effect, so nothing moves when it shows. -->
			<span class="warn">{electedWarn}</span>
			<span class="muted">{t('elections.deck', { draw: table.deck, discard: table.discard })}</span>
		{/if}
	</div>
</div>

<style>
	.tracks {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.tracks[data-beside] {
		flex-flow: row wrap;
	}
	[data-beside] > .track {
		flex: 1 1 0;
		min-inline-size: 0;
	}
	[data-beside] > .foot {
		flex-basis: 100%;
	}
	.track {
		border: 0.08rem solid var(--on-surface-muted);
		border-radius: var(--radius-md);
		padding: var(--space-1) var(--space-2) var(--space-2);
		background: var(--surface);
	}
	.name {
		display: block;
		text-align: center;
		font-size: 0.85rem;
		font-weight: 600;
		margin-bottom: var(--space-1);
	}
	.track[data-side='good'] .name {
		color: var(--good-text);
	}
	.track[data-side='evil'] .name {
		color: var(--evil-text);
	}
	.slots {
		container-type: inline-size;
		display: grid;
		grid-template-columns: repeat(var(--slots), minmax(0, 1fr));
		gap: 0.3rem;
	}
	.slot {
		aspect-ratio: 3 / 4;
		border: 0.08rem dashed var(--on-surface-muted);
		border-radius: var(--radius-sm);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		font-size: min(0.8rem, 2.4cqi);
		line-height: 1.15;
		padding: 0.15rem;
		color: var(--on-surface-muted);
		overflow: hidden;
		hyphens: auto;
	}
	.slot small {
		font-size: 0.85em;
	}
	.slot[data-next] {
		border-style: solid;
		border-color: var(--accent);
		color: var(--on-surface);
	}
	.slot.quest {
		aspect-ratio: 1;
		border-radius: 50%;
	}
	.size {
		font-size: 1.6em;
		font-weight: 600;
	}
	.slot[data-filled][data-side='good'] {
		background: var(--good);
		forced-color-adjust: none;
		border-color: var(--good);
		color: var(--on-good);
	}
	.slot[data-filled][data-side='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		border-color: var(--evil);
		color: var(--on-evil);
	}
	.face {
		font-weight: 600;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		justify-content: space-between;
		font-size: 0.8rem;
	}
	.fails {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.pip {
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		border: 0.08rem solid var(--on-surface-muted);
	}
	.pip[data-on] {
		background: var(--evil);
		forced-color-adjust: none;
		border-color: var(--evil);
	}
	.warn {
		color: var(--evil-text);
		min-height: 1lh;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
