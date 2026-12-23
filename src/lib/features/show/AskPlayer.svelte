<script lang="ts">
	import { untrack } from 'svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { useNightSend } from './night-send.svelte.ts';

	/**
	 * Ask the player who wakes to choose players on their own board, in an online game (plan M161;
	 * Trevor, 2026-12-23, "A: Middle of the board"): what they confirm fills in the step's own
	 * drop-downs. Asked, it waits; once their choice is taken off here, they can be asked again.
	 */
	interface Props {
		seatId: SeatId;
		/** How many players they choose. */
		count: number;
		/** They may choose no one. */
		orNoOne?: boolean;
		/** The players chosen in the step now; without it, they can be asked again once they answer. */
		chosen?: readonly SeatId[];
		onAnswer?: (seats: readonly SeatId[]) => void;
	}

	let { seatId, count, orNoOne = false, chosen, onAnswer }: Props = $props();

	const send = useNightSend();
	const what = $derived(`ask:${seatId}`);
	const item = $derived(send?.sent(what)[0]);
	const answer = $derived(item?.answer);
	/** One word per answer, so another message from the room never fills them in again. */
	const answered = $derived(item && answer && [item.id, ...answer].join(' '));
	$effect(() => {
		if (answered) untrack(() => answer && onAnswer?.(answer));
	});
	const asked = $derived(
		!!item && (!answer || (!!chosen && answer.every((s) => chosen.includes(s))))
	);
</script>

{#if send?.on}
	<Button
		variant={asked || (answer && !chosen) ? 'quiet' : 'accent'}
		disabled={asked || !send.reaches(seatId)}
		data-testid="ask-player"
		onclick={() => send.ask(what, seatId, count, orNoOne)}
		><span class="names"
			><span data-off={asked || undefined} aria-hidden={asked}
				>{t('show.send.ask')}
				<PlayerBadge name={seatName(send.game, seatId)} /></span
			><span data-off={!asked || undefined} aria-hidden={!asked}>{t('show.send.asked')}</span></span
		></Button
	>
{/if}

<style>
	/* Both labels keep the button one width. */
	.names {
		display: grid;
		white-space: nowrap;
	}
	.names > span {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
	}
	[data-off] {
		visibility: hidden;
	}
</style>
