<script lang="ts">
	import type { CharacterLookup, DayLog, Game } from '#lib/core/model/index.ts';
	import { nominationLog, type LoggedNomination } from '#lib/core/rules/day/nomination-log.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * A day's nominations, in the order they were made (Trevor, 2026-12-22: "Make sure
	 * Storyteller has vote and nomination log"): who was nominated and by whom, who voted, the
	 * votes and those needed, and what came of it. The Storyteller's only: it shows characters.
	 */
	interface Props {
		game: Game;
		characters: CharacterLookup;
		day: DayLog;
		/** A tap on a nomination sets its votes; left out, the log is only read. */
		onEdit?: (nomination: LoggedNomination) => void;
	}
	let { game, characters, day, onEdit }: Props = $props();
	const log = $derived(nominationLog(day));
</script>

{#snippet lines({ nominator, nominee, votes, result }: LoggedNomination, editable: boolean)}
	<span class="who"
		>{#if nominee}<SeatBadge {game} {characters} seatId={nominee} interactive={false} />{:else}{t(
				'nomination-vote.log.host'
			)}{/if}</span
	>
	<span class="tally"
		>{#if votes}<!-- eslint-disable-next-line grim/count-badge -- "4 votes", its number large (Trevor's pick, 2026-12-22) -->
			<b>{votes.count}</b>
			{t('nomination-vote.log.votes', { count: votes.count })}{:else if editable}<Icon
				name="edit"
			/>{/if}</span
	>
	<span class="by"
		>{t('nomination-vote.log.by')}
		{#if nominator}<PlayerBadge name={seatName(game, nominator)} />{:else}{t(
				'nomination-vote.log.host'
			)}{/if}</span
	>
	<span class="end"
		>{#if votes?.needed !== undefined}{t('nomination-vote.log.needed', {
				needed: votes.needed
			})}{/if}</span
	>
	<span class="voters"
		>{#if votes}<Icon name="vote" />{#each votes.voters as seatId (seatId)}<span class="voter"
					><PlayerBadge name={seatName(game, seatId)} />{#if votes.ghostVotes.includes(seatId)}<Icon
							name="ghostVote"
						/>{/if}</span
				>{:else}<NoneState inline />{/each}{:else if nominee}{t(
				'nomination-vote.log.notSet'
			)}{/if}</span
	>
	<span class="end result">{result ? t(`nomination-vote.log.result.${result}`) : ''}</span>
{/snippet}

<ol data-testid="nomination-log">
	{#each log as nomination (nomination.entryId)}
		{@const { entryId, nominee, result } = nomination}
		<li data-result={result} data-entry={entryId}>
			{#if onEdit && nominee}
				<button type="button" class="nomination" onclick={() => onEdit(nomination)}
					>{@render lines(nomination, true)}</button
				>
			{:else}<div class="nomination">{@render lines(nomination, false)}</div>{/if}
		</li>
	{:else}<NoneState as="li" icon="vote" text={t('none.nominations')} />{/each}
</ol>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		--icon-size: 1.1em;
	}
	li + li {
		border-top: var(--border-width) solid var(--border);
	}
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
