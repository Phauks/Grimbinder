<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { useNightSend } from './night-send.svelte.ts';
	import SendToPlayer from './SendToPlayer.svelte';

	/**
	 * Show to player as an eye, beside an answer a night step offers (Trevor, 2026-11-06:
	 * "Instead of show to player. Change to eyeball"). The same eye as the step's own Show to
	 * player beside its X, outlined so it reads as something to tap in a row of text.
	 *
	 * In an online game's night step it has Send beside it (SendToPlayer): the same card, on the
	 * player's own device.
	 */
	interface Props extends Omit<HTMLButtonAttributes, 'onclick'> {
		onclick: () => void;
		/** What it shows, to tell the step's cards apart once one is sent. */
		what: string;
		/** Whose card it is; the step's own players unless given. */
		to?: readonly SeatId[];
		/** The players a Storyteller at a table points at with this card. */
		points?: readonly SeatId[];
		/** The Send is drawn elsewhere, where there is room for it. */
		alone?: boolean;
	}
	let { onclick, what, to, points, alone = false, ...rest }: Props = $props();
	const send = useNightSend();
</script>

{#snippet eye()}<IconButton
		icon="showToPlayer"
		label={t('show.toPlayer')}
		outlined
		{...rest}
		{onclick}
	/>{/snippet}

{#if send?.on && !alone}
	<span class="show">
		<SendToPlayer
			{what}
			{to}
			disabled={!!rest.disabled}
			onsend={(target) => send.run({ ...target, points }, onclick)}
			lead={eye}
		/>
	</span>
{:else}{@render eye()}{/if}

<style>
	.show {
		display: inline-flex;
		max-width: 100%;
		margin-inline-start: auto;
	}
</style>
