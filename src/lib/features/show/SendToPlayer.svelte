<script lang="ts">
	import type { Snippet } from 'svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { useNightSend } from './night-send.svelte.ts';

	/**
	 * Send to a player, on their own device in an online game (plan M161; Trevor, 2026-12-23, "A:
	 * Middle of the board"), beside a night step's eye. Once sent it is Take back, in the same
	 * place, and says when they have seen it; closed by the player, it can be sent again. Off
	 * while none of the players has a device in the room.
	 */
	interface Props {
		/** Tells this button from the step's others. */
		what: string;
		/** Who gets it; the step's own players unless given. */
		to?: readonly SeatId[];
		disabled?: boolean;
		/** Sends it, with the target. */
		onsend: (target: { key: string; to: readonly SeatId[] }) => void;
		/** Asks who gets it first (`onsend` with nobody): a card for a player the step doesn't name. */
		choose?: boolean;
		/** Before the button: the eye. */
		lead?: Snippet;
	}

	let { what, to, disabled = false, onsend, choose = false, lead }: Props = $props();

	const send = useNightSend();
	const seats = $derived(choose ? [] : (to ?? send?.holders ?? []));
	const reached = $derived(
		(choose ? (send?.game.seating ?? []) : seats).some((s) => send?.reaches(s))
	);
	const sent = $derived(send?.sent(what) ?? []);
	const open = $derived(sent.some((item) => !item.closed));
	const seen = $derived(sent.length > 0 && sent.every((item) => item.seen));
</script>

{#if send?.on && (choose || seats.length > 0)}
	<span class="send" data-testid="send-to-player">
		<!-- Its room is kept, so nothing moves once they have seen it. -->
		<span class="seen" role="status" data-off={!seen || undefined}
			><Icon name="check" /><span aria-hidden={!seen}>{t('show.send.seen')}</span></span
		>
		{@render lead?.()}
		<Button
			variant={open ? 'quiet' : 'accent'}
			disabled={!open && (disabled || !reached)}
			onclick={() => (open ? send.takeBack(what) : onsend({ key: what, to: seats }))}
			><span class="names"
				><span data-off={open || undefined} aria-hidden={open}
					>{#if choose}{t('show.send.choose')}{:else if seats.length === 1}{t('show.send.to')}
						<PlayerBadge name={seatName(send.game, seats[0])} />{:else}{t('show.send.toCount', {
							count: seats.length
						})}{/if}</span
				><span data-off={!open || undefined} aria-hidden={!open}>{t('show.send.takeBack')}</span
				></span
			></Button
		>
	</span>
{/if}

<style>
	.send {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		max-width: 100%;
	}
	.send :global(.button) {
		padding-inline: var(--space-2);
		min-width: 0;
	}
	.seen {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	/* Both labels keep the button one width, so it doesn't move under the finger. */
	.names {
		display: grid;
		min-width: 0;
		white-space: nowrap;
	}
	.names > span {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-width: 0;
	}
	[data-off] {
		visibility: hidden;
	}
</style>
