<script lang="ts">
	import type { CharacterLookup, DayLog, Game, SeatId } from '#lib/core/model/index.ts';
	import {
		nominationBy,
		nominationLog,
		type LoggedNomination
	} from '#lib/core/rules/day/nomination-log.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NominationRow from './NominationRow.svelte';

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
		/** Only the nominations one of these seats took part in; with none, every one. */
		about?: readonly SeatId[];
	}
	let { game, characters, day, onEdit, about = [] }: Props = $props();
	const log = $derived(nominationLog(day).filter((n) => nominationBy(n, about)));
</script>

<ol data-testid="nomination-log">
	{#each log as nomination (nomination.entryId)}
		{@const { entryId, nominator, nominee, votes, result } = nomination}
		<li data-result={result} data-entry={entryId}>
			<NominationRow
				by={nominator && seatName(game, nominator)}
				votes={votes && {
					...votes,
					voters: votes.voters.map((id) => ({
						name: seatName(game, id),
						ghost: votes.ghostVotes.includes(id)
					}))
				}}
				{result}
				votable={!!nominee}
				onclick={onEdit && nominee ? () => onEdit(nomination) : undefined}
			>
				{#snippet who()}{#if nominee}<SeatBadge
							{game}
							{characters}
							seatId={nominee}
							interactive={false}
						/>{:else}{t('nomination-vote.log.host')}{/if}{/snippet}
			</NominationRow>
		</li>
	{:else}<NoneState as="li" icon="vote" text={t('none.nominations')} />{/each}
</ol>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: var(--border-width) solid var(--border);
	}
</style>
