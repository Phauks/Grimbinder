<!--
	The day's Execution on the board (Trevor, 2026-11-06: "make the storyteller pick the player
	who dies on the screen, then confirm it", option B). It lies over the bank's strip of tokens
	and nothing else, so no seat is covered: its question on the strip's top edge where the
	captions sit, No execution and Cancel in the strip, and the bank's own button turned into
	Confirm (`PhaseFlow.run`). A tap on a seat picks it. When executing the player has more to
	decide, the board opens the Execution sheet instead (`PhaseFlow.pick`).
-->
<script lang="ts">
	import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import BankAsk from './BankAsk.svelte';
	import { NO_EXECUTION, type PhaseFlow } from './phase-flow.svelte.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';

	interface Props {
		flow: PhaseFlow;
		game: Game;
		characters: CharacterLookup;
	}

	let { flow, game, characters }: Props = $props();

	const seatId = $derived(flow.pickedSeat);
	const ask = $derived(
		seatId
			? t('day.executePick', { name: slot('player') })
			: flow.picked === NO_EXECUTION
				? t('day.executePickNone')
				: t('day.executePickAsk')
	);
</script>

<BankAsk label={t('day.execution')} testid="execution-pick" onCancel={() => flow.cancelPick()}>
	{#snippet question()}<Sentence text={ask}
			>{#snippet fill()}<SeatBadge
					{game}
					{characters}
					{seatId}
					interactive={false}
				/>{/snippet}</Sentence
		>{/snippet}
	<span class="no-one"
		><Chip pressed={flow.picked === NO_EXECUTION} onclick={() => flow.pick(NO_EXECUTION)}
			>{t('day.noExecution')}</Chip
		></span
	>
	<!-- Cancel at the end, beside the bank's button, which is Confirm while this shows. -->
	<span class="cancel"
		><Button variant="quiet" onclick={() => flow.cancelPick()}>{t('common.cancel')}</Button></span
	>
</BankAsk>

<style>
	.no-one {
		flex: none;
		white-space: nowrap;
	}
	.cancel {
		margin-inline-start: auto;
	}
</style>
