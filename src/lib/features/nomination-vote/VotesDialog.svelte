<script lang="ts">
	import type { Command } from '#lib/core/engine/index.ts';
	import type { CharacterLookup, Game, SeatId } from '#lib/core/model/index.ts';
	import type { LoggedNomination } from '#lib/core/rules/day/nomination-log.ts';
	import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';
	import { blockThreshold } from '#lib/core/rules/day/voting.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';

	/**
	 * Sets who voted on one of today's nominations by hand: for a table that doesn't vote on its
	 * phones, or to put a count right. The ghost marks the dead, whose vote is their ghost vote.
	 */
	interface Props {
		open: boolean;
		nomination: LoggedNomination;
		game: Game;
		characters: CharacterLookup;
		run: (command: Command) => boolean;
	}
	let { open = $bindable(), nomination, game, characters, run }: Props = $props();

	let voters = $derived<readonly SeatId[]>(nomination.votes?.voters ?? []);
	const count = $derived(voters.reduce((sum, s) => sum + voteWorth(game, s, characters), 0));
	const needed = $derived(nomination.votes?.needed ?? blockThreshold(game, characters).needed);
	const seats = $derived(game.seating.filter((s) => !game.seats[s].notInPlay));

	function confirm() {
		run({ type: 'RecordVotes', entryId: nomination.entryId, voters: [...voters] });
		open = false;
	}
</script>

<Dialog bind:open title={t('nomination-vote.log.for')}>
	{#snippet heading()}{t('nomination-vote.log.for')}
		<SeatBadge {game} {characters} seatId={nomination.nominee} interactive={false} />{/snippet}
	<p data-testid="votes-sum">
		<!-- eslint-disable-next-line grim/count-badge -- "4 votes", its number large (Trevor's pick, 2026-12-22) -->
		<b>{count}</b>
		{t('nomination-vote.log.votes', { count })}{#if needed !== undefined}, {t(
				'nomination-vote.log.needed',
				{ needed }
			)}{/if}
	</p>
	<div class="seats">
		{#each seats as seatId (seatId)}
			{@const on = voters.includes(seatId)}
			<Chip
				pressed={on}
				onclick={() => (voters = on ? voters.filter((s) => s !== seatId) : [...voters, seatId])}
				><!-- eslint-disable-next-line grim/names-as-badges -- the chip is the name's own pill -->
				<span class="name">{seatName(game, seatId)}</span>{#if game.seats[seatId].dead}<Icon
						name="ghostVote"
						weight={game.seats[seatId].ghostVoteUsed ? 'regular' : 'fill'}
					/>{/if}</Chip
			>
		{/each}
	</div>
	{#snippet actions()}<ModalActions onCancel={() => (open = false)} onConfirm={confirm} />{/snippet}
</Dialog>

<style>
	p {
		margin: 0 0 var(--space-3);
		color: var(--on-surface-muted);
	}
	b {
		color: var(--heading);
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	.seats {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(6 * var(--u)), 1fr));
		gap: var(--space-2);
	}
	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
