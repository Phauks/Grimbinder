<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { NominationOutcome } from '#lib/core/sync/room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * What came of a counted vote, over its clock (Trevor, 2026-12-24: "The Nomination of X
	 * failed. Y is on the block"): what it did to the nominated player, then who is on the block.
	 */
	interface Props {
		outcome: NominationOutcome;
		nominee: SeatId;
		nameOf: (seatId: SeatId) => PlayerName | undefined;
	}
	let { outcome, nominee, nameOf }: Props = $props();

	type Line = 'on' | 'failed' | 'tied' | 'off' | 'still' | 'nobody';
	const FIRST = { 'on-the-block': 'on', short: 'failed', tied: 'tied' } as const;
	const lines = $derived.by((): { line: Line; seatId?: SeatId }[] => {
		const { result, before } = outcome;
		const first = { line: FIRST[result], seatId: nominee };
		// The first on the block took nobody's place.
		if (result === 'on-the-block')
			return before ? [first, { line: 'off', seatId: before }] : [first];
		return [
			first,
			result === 'short' && before ? { line: 'still', seatId: before } : { line: 'nobody' }
		];
	});
	/** The words round the player's name. */
	const words = (line: Line) => t(`nomination-vote.outcome.${line}`, { name: '\n' }).split('\n');
</script>

<span class="outcome" role="status" data-testid="vote-outcome">
	{#each lines as { line, seatId } (line)}
		{@const [before, after] = words(line)}
		<span class="line"
			>{before}{#if seatId}<PlayerBadge name={nameOf(seatId) ?? ('' as PlayerName)} />{/if}{after ??
				''}</span
		>
	{/each}
</span>

<style>
	.outcome {
		display: grid;
		justify-items: center;
		gap: 0.2em;
		inline-size: max-content;
		max-inline-size: calc(0.92 * var(--board));
		padding: 0.4em 0.9em;
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow:
			inset 0 0 0 calc(0.1 * var(--u)) var(--heading),
			var(--shadow);
		color: var(--on-surface);
		text-align: center;
	}
	.line:first-child {
		font-weight: 700;
	}
	.line:not(:first-child) {
		font-size: 0.88em;
	}
</style>
