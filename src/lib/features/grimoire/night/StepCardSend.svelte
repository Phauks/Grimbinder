<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { StepCard } from '#lib/core/rules/night/info-token-characters.ts';
	import SeatChooser from '#lib/features/grimoire/seats/SeatChooser.svelte';
	import InfoTokenText from '#lib/features/info-tokens/InfoTokenText.svelte';
	import { useNightSend } from '#lib/features/show/night-send.svelte.ts';
	import SendToPlayer from '#lib/features/show/SendToPlayer.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Send for a card a step's text names, under its line: the text may mean another player than
	 * the one who wakes (the Pit-Hag's "You are"), so who gets it is asked first.
	 */
	interface Props {
		card: StepCard;
		/** Tells this card from the step's others. */
		what: string;
		/** Opens the card, as its eye does. */
		onchoose: (token: StepCard['token'], filled?: StepCard['filled']) => void;
	}

	let { card, what, onchoose }: Props = $props();

	const send = useNightSend();
	let open = $state(false);
	function choose(seatId: SeatId) {
		open = false;
		send?.run({ key: what, to: [seatId] }, () => onchoose(card.token, card.filled));
	}
</script>

{#if send?.on}
	<span class="send-card"
		><InfoTokenText text={card.token.text} /><SendToPlayer
			{what}
			choose
			onsend={() => (open = true)}
		/></span
	>
	<SeatChooser
		bind:open
		title={t('show.send.choose')}
		game={send.game}
		characters={send.characters}
		offer={(seatId) => !!send.reaches(seatId)}
		onChoose={choose}
	/>
{/if}

<style>
	.send-card {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1) var(--space-2);
		padding-top: var(--space-1);
		color: var(--on-surface-muted);
	}
</style>
