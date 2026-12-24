<script lang="ts" module>
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { NominationResult } from '#lib/core/rules/day/nomination-log.ts';

	/** What a row says of a nomination, besides who was nominated. */
	export interface NominationLine {
		/** Left out when the Storyteller nominated. */
		by?: PlayerName;
		votes?: { count: number; needed?: number; voters: { name: PlayerName; ghost?: boolean }[] };
		/** Everyone voted with eyes closed, so players are not told the votes. */
		secret?: boolean;
		result?: NominationResult;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * One nomination of a day, drawn the same in the Storyteller's Votes (NominationLog) and in
	 * players' History (PlayerHistory): who was nominated and by whom, the votes and those needed,
	 * who voted, and what came of it.
	 */
	interface Props extends NominationLine {
		/** Who was nominated: the Storyteller sees the character, a player the name. */
		who: Snippet;
		/** There was someone to vote for, so votes not there yet are votes not set. */
		votable?: boolean;
		/** A tap sets its votes; left out, the row is only read. */
		onclick?: () => void;
	}
	let { who, by, votes, secret, result, votable = true, onclick }: Props = $props();
</script>

{#snippet lines()}
	<span class="who">{@render who()}</span>
	<span class="tally"
		>{#if votes}<!-- eslint-disable-next-line grim/count-badge -- "4 votes", its number large (Trevor's pick, 2026-12-22) -->
			<b>{votes.count}</b>
			{t('nomination-vote.log.votes', { count: votes.count })}{:else if onclick}<Icon
				name="edit"
			/>{/if}</span
	>
	<span class="by"
		>{t('nomination-vote.log.by')}
		{#if by}<PlayerBadge name={by} />{:else}{t('nomination-vote.log.host')}{/if}</span
	>
	<span class="end"
		>{#if votes?.needed !== undefined}{t('nomination-vote.log.needed', {
				needed: votes.needed
			})}{/if}</span
	>
	<span class="voters"
		>{#if votes}<Icon name="vote" />{#each votes.voters as { name, ghost }, i (i)}<span
					class="voter"
					><PlayerBadge {name} />{#if ghost}<Icon name="ghostVote" />{/if}</span
				>{:else}<NoneState inline />{/each}{:else if secret}{t(
				'nomination-vote.log.secret'
			)}{:else if votable}{t('nomination-vote.log.notSet')}{/if}</span
	>
	<span class="end result">{result ? t(`nomination-vote.log.result.${result}`) : ''}</span>
{/snippet}

{#if onclick}
	<button type="button" class="nomination" data-result={result} {onclick}>{@render lines()}</button>
{:else}<div class="nomination" data-result={result}>{@render lines()}</div>{/if}

<style>
	.nomination {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: baseline;
		gap: var(--space-1) var(--space-2);
		box-sizing: border-box;
		width: 100%;
		padding: var(--space-3) var(--space-2);
		border: 0;
		background: none;
		color: var(--on-surface-muted);
		font: inherit;
		text-align: start;
		--icon-size: 1.1em;
	}
	button.nomination {
		cursor: pointer;
	}
	/* The one who dies as it stands, marked down its side. */
	[data-result='on-the-block'],
	[data-result='executed'] {
		background: var(--surface-selected);
		box-shadow: inset calc(0.1875 * var(--u)) 0 0 var(--heading);
	}
	.who {
		min-width: 0;
		color: var(--on-surface);
	}
	.tally,
	.end {
		text-align: end;
		white-space: nowrap;
	}
	.tally b {
		color: var(--on-surface);
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	[data-result='on-the-block'] :is(b, .result),
	[data-result='executed'] :is(b, .result) {
		color: var(--heading);
		font-weight: 700;
	}
	.voters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) 0.375em;
		min-width: 0;
	}
	.voter {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		min-width: 0;
	}
</style>
