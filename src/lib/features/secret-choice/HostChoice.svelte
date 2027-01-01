<script lang="ts">
	import type { Game } from '#lib/core/model/index.ts';
	import { isSaved, type SecretStakes } from '#lib/core/secret-choice/round.ts';
	import { STORYTELLER_CHOOSES, type Chooser } from '#lib/core/secret-choice/types.ts';
	import type { SecretChoiceHostView } from '#lib/core/sync/room.ts';
	import { slot } from '#lib/features/characters/slots.ts';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import { chooserName, seatChoices } from './chooser-name.ts';
	import ChoiceOnBoard from './ChoiceOnBoard.svelte';
	import PassDevice from './PassDevice.svelte';
	import { secretChoices } from './secret-choices.svelte.ts';
	import WinnerDialog from './WinnerDialog.svelte';

	/**
	 * The Storyteller's side of a secret choice, in the middle of their board: who has chosen, this
	 * device passed to whoever has none, who won when they played with their hands, and what it
	 * decides.
	 */
	interface Props {
		game: Game;
		choice: SecretChoiceHostView;
		points: readonly SeatPoint[];
		size: number;
		board: { width: number; height: number };
		/** Where the card is, for the reminders to keep clear of. */
		box?: { x: number; y: number; w: number; h: number };
		/** What it was played for is decided: the execution asks again with that filled in. */
		onSettle: (stakes: SecretStakes, saved: boolean) => void;
	}

	let { game, choice, points, size, board, box = $bindable(), onSettle }: Props = $props();

	const nameOf = (chooser: Chooser) => chooserName(game, chooser);
	const { rule, outcome, stakes } = $derived(choice);
	const waiting = $derived(choice.choosers.filter((c) => !choice.ready.includes(c)));
	const two = $derived(choice.choosers.length === 2);
	/** In a crowd, the next one with no device of their own; of two, each has a button. */
	const next = $derived(
		two || outcome ? undefined : waiting.find((c) => !secretChoices.hasDevice(c))
	);
	const saved = $derived(isSaved(choice));
	/** A draw that is played again has no one saved yet. */
	const replay = $derived(!!outcome?.draw && rule.draw === 'again');

	let passing = $state<Chooser>();
	let passOpen = $state(false);
	let winnerOpen = $state(false);
	function passTo(chooser: Chooser) {
		passing = chooser;
		passOpen = true;
	}
	const seats = $derived(seatChoices(game));
</script>

<ChoiceOnBoard
	{choice}
	{nameOf}
	{seats}
	{points}
	{size}
	{board}
	bind:box
	onClose={() => secretChoices.close(choice)}
>
	{#snippet pass(chooser)}
		{#if secretChoices.hasDevice(chooser)}<span class="muted">{t('secret-choice.choosing')}</span
			>{:else}<Button onclick={() => passTo(chooser)}
				>{t(
					chooser === STORYTELLER_CHOOSES ? 'secret-choice.choose' : 'secret-choice.pass'
				)}</Button
			>{/if}
	{/snippet}
	{#snippet actions()}
		{#if outcome}
			<Button variant={replay ? 'accent' : undefined} onclick={() => secretChoices.again(choice)}
				>{t('secret-choice.again')}</Button
			>
			{#if stakes}<Button
					variant={replay ? undefined : 'accent'}
					onclick={() => onSettle(stakes, saved)}
					><span class="name"
						><Sentence
							text={t(saved ? 'secret-choice.lives' : 'secret-choice.dies', {
								name: slot(stakes.seatId)
							})}>{#snippet fill()}<PlayerBadge name={nameOf(stakes.seatId)} />{/snippet}</Sentence
						></span
					></Button
				>{/if}
		{:else}
			<Button onclick={() => (winnerOpen = true)}>{t('secret-choice.setWinner')}</Button>
			{#if next}<Button variant="accent" onclick={() => passTo(next)}
					><span class="name"
						><Sentence text={t('secret-choice.passTo', { name: slot(next) })}
							>{#snippet fill()}<PlayerBadge name={nameOf(next)} />{/snippet}</Sentence
						></span
					></Button
				>{/if}
		{/if}
	{/snippet}
</ChoiceOnBoard>

{#if passing}
	<PassDevice
		bind:open={passOpen}
		{rule}
		name={nameOf(passing)}
		own={passing === STORYTELLER_CHOOSES}
		{seats}
		onPick={(pick) => passing && secretChoices.pickFor(choice, passing, pick)}
	/>
{/if}
<WinnerDialog
	bind:open={winnerOpen}
	choosers={choice.choosers}
	{nameOf}
	onConfirm={(winners) => secretChoices.setWinner(choice, winners)}
/>

<style>
	.muted {
		color: var(--on-surface-muted);
	}
	.name {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
	}
</style>
