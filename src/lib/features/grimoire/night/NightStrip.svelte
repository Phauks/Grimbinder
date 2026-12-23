<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { rise } from '#lib/ui/motion.ts';
	import NightAlerts from './NightAlerts.svelte';
	import StepIfChosen from './StepIfChosen.svelte';
	import NightSuggested from './NightSuggested.svelte';
	import { stepNightNumbers } from '#lib/core/rules/night/night-numbers.ts';
	import { type Night } from '#lib/core/model/overrides.ts';
	import { type NightStep } from '#lib/core/rules/night/night-order.ts';
	import { alignmentOf } from '#lib/core/model/index.ts';
	import NightText from '#lib/features/reference/NightText.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import StepFocusSetting from './StepFocusSetting.svelte';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { seatName, stepName } from './night-steps.ts';
	import { stepHolders } from '#lib/core/rules/night/board-steps.ts';
	import { setTermsPlain } from '#lib/features/glossary/term-handler.ts';
	import StepPiece from './StepPiece.svelte';

	/**
	 * Walking through the night (Trevor, 2026-10-16): the current step under the board, with
	 * TPI's text, and Previous and Next. Next ticks the step; tapping the step opens it to be
	 * filled in. A fixed height, so moving between steps never moves the board.
	 */
	interface Props {
		grimoire: Grimoire;
		steps: readonly NightStep[];
		night: Night;
		index: number;
		onIndex: (index: number) => void;
		onOpen: (step: NightStep) => void;
		onClose: () => void;
		/** Next on the last step: nothing is left, so the board points at End night. */
		onPastEnd?: () => void;
		/**
		 * A special rule keeps this step's player asleep (I See Dead People: poisoned players
		 * don't wake), named by the rule. The board works it out, so night steps stay mode-free.
		 */
		asleepBy?: string;
		/** A special rule leaves this step's seat to no one (The Ballad of Seat 7), named by the rule. */
		emptySeatBy?: string;
		/** The player a special rule says the Demon attacks tonight (Trained Killer), and the rule. */
		attack?: { seat: string; by: string };
	}

	// The step is one button that opens it; its words are explained in the step it opens.
	setTermsPlain();
	let {
		grimoire,
		steps,
		night,
		index,
		onIndex,
		onOpen,
		onClose,
		onPastEnd,
		asleepBy,
		emptySeatBy,
		attack
	}: Props = $props();

	const game = $derived(grimoire.game);
	const step = $derived(steps[index]);
	const holders = $derived(step ? stepHolders(game, step, grimoire.open.characters) : []);
	const ticked = $derived(step ? grimoire.isNightStepDone(night, step) : false);

	// The step's reminders in the bank: ringed, alone or first (Trevor, 2026-10-17).
	let focusOpen = $state(false);
	let focusButton = $state<HTMLElement>();

	const last = $derived(index >= steps.length - 1);
	/*
	 * The count is the step's number on the token's leaf (Trevor, 2026-11-04: "so that dawn does
	 * not count ... the number matches what would appear on a token"): counted among the
	 * characters that wake tonight, the same filter as the board's leaves, so Dusk, Dawn, Minion
	 * info and Demon info have none. A character that wakes again keeps its first number.
	 */
	const numbers = $derived(stepNightNumbers(steps));
	const number = $derived(
		step?.kind === 'character' && step.character && !step.afterDawn
			? numbers.get(step.character.id)
			: undefined
	);
	function next() {
		if (step && !ticked) grimoire.toggleNightStep(night, step, { startDay: false });
		if (!last) onIndex(index + 1);
		// Nothing after it: show where the night ends (Trevor, 2026-10-19).
		else onPastEnd?.();
	}
</script>

<!-- Rises into place under the board rather than appearing at once (Trevor, 2026-10-19); it is
     positioned over the space below, so nothing moves. `global`: it plays when the board's
     walk-through starts or ends, not only inside this component. -->
<section
	class="strip"
	aria-label="Night walk-through"
	data-testid="night-strip"
	data-walk
	data-step={index + 1}
	data-steps={steps.length}
	in:rise|global
	out:rise|global={{ speed: 'fast' }}
>
	<IconButton
		icon="back"
		label="Previous step"
		disabled={index === 0}
		onclick={() => onIndex(index - 1)}
	/>
	{#if step}
		<!-- The character as every list draws it, with its ability turned off (Trevor,
		     2026-11-02), and Dusk, Dawn and the info steps as the same row with their picture
		     (Trevor, 2026-11-03): the ring opens its details, the band names it and its player,
		     and the band opens the step. The count is the night's, so it sits under the band's end
		     as plain text, as the Night tab's does: beside it, it cut the names short (Trevor,
		     2026-12-23). -->
		{@const one = !step.storytellerAbility && holders.length === 1 ? holders[0] : undefined}
		<span class="row" class:ticked>
			<StepPiece
				{step}
				template="name"
				info
				alignment={one && step.character ? alignmentOf(game, one) : undefined}
				playerName={one ? seatName(game, one) : undefined}
				onclick={() => onOpen(step)}
			>
				{#snippet tags()}{#if step.again}<span class="again">again</span>{/if}{/snippet}
			</StepPiece>
			{#if number !== undefined}<span class="count"
					><CountBadge count={number} total={numbers.size} plain /></span
				>{/if}
		</span>
		<button type="button" class="step" class:ticked onclick={() => onOpen(step)}>
			<span class="body">
				<!-- The step's name for the button's own label; the row above shows it. -->
				<span class="name visually-hidden"><strong data-walk-name>{stepName(step)}</strong></span>
				{#if holders.length > 1}<span class="who"
						>{#each holders as seatId, i (seatId)}{i > 0 ? ', ' : ''}<PlayerBadge
								name={seatName(game, seatId)}
							/>{/each}</span
					>{/if}
				<!-- Inside the strip's fixed height, which scrolls, so nothing outside moves. -->
				{#if asleepBy}<span class="asleep" data-testid="step-asleep"
						>Poisoned: doesn’t wake ({asleepBy})</span
					>{/if}
				{#if emptySeatBy}<span class="empty-seat" data-testid="step-empty-seat"
						>No player: make its choices ({emptySeatBy})</span
					>{/if}
				{#if attack}<span class="attack" data-testid="step-attack"
						>Attacks {attack.seat} ({attack.by})</span
					>{/if}
				<!-- What to do comes before any information (Trevor, 2026-10-20). -->
				<span class="text">
					<!-- Every step's text the same way, Dusk and Dawn too (Trevor, 2026-11-06). -->
					{#if step.reminder}
						<NightText
							text={step.reminder}
							character={step.character}
							name={stepName(step)}
							{night}
							alignment={one && step.character ? alignmentOf(game, one) : undefined}
						/>
					{/if}
				</span>
				<NightAlerts {grimoire} {step} compact />
				<StepIfChosen {grimoire} {step} compact />
				<NightSuggested {grimoire} {step} compact />
			</span>
		</button>
	{:else}
		<NoneState inline />
	{/if}
	<!-- Next ticks the step; the bank's End night ends the night (Trevor, 2026-10-18), and Next
	     past the last step lights it up (Trevor, 2026-10-19). -->
	<IconButton icon="forward" label="Next step" onclick={next} />
	<!-- In the top corner (Trevor, 2026-10-16), so Previous and Next own the sides. The step
	     reminders setting is behind ⋯, the app's icon for more choices (Trevor, 2026-10-18). -->
	<span class="corner">
		<span bind:this={focusButton}
			><IconButton
				icon="more"
				label="Character reminders"
				onclick={() => (focusOpen = !focusOpen)}
			/></span
		>
		<IconButton icon="close" label="Stop the walk-through" onclick={onClose} />
	</span>
</section>

<Popover bind:open={focusOpen} title="Character reminders" anchor={focusButton}>
	<StepFocusSetting />
</Popover>

<style>
	.strip {
		position: absolute;
		left: 0;
		right: 0;
		/* Under the step's reminders tray (NightTray). */
		top: calc(100% + 2 * var(--space-2) + var(--tray-h));
		z-index: var(--z-above-2);
		display: flex;
		align-items: stretch;
		gap: var(--space-1);
		height: var(--strip-h);
		box-sizing: border-box;
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	/* Previous and Next are the big targets down each side, under the Stop corner. */
	.strip > :global(button:not(.step)) {
		align-self: stretch;
		height: auto;
		margin-top: var(--tap-target);
	}
	.corner {
		position: absolute;
		top: 0;
		right: 0;
		z-index: var(--z-above);
		display: flex;
	}
	.step {
		flex: 1;
		min-width: 0;
		display: flex;
		gap: var(--space-2);
		align-items: flex-start;
		padding: var(--space-1);
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.step:hover {
		background: var(--surface-selected);
	}
	.step.ticked .body,
	.row.ticked {
		opacity: 0.6;
	}
	.body {
		display: grid;
		min-width: 0;
		max-height: 100%;
		overflow-y: auto;
		/* Scrolls by swipe or wheel, with no bar drawn (Trevor, 2026-10-16). */
		scrollbar-width: none;
	}
	.body::-webkit-scrollbar {
		display: none;
	}
	.who {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--font-player);
		color: var(--on-surface-muted);
	}
	/*
	 * In the gap between the band and the text, at the band's end, right-aligned before ⋯ and X
	 * (Trevor, 2026-10-20). The row pads its band by --space-1. A tap there is the band's.
	 */
	.count {
		position: absolute;
		top: calc(var(--space-1) + 1.7em);
		right: var(--space-3);
		display: grid;
		align-items: center;
		height: calc(var(--tap-target) + var(--space-1) - 1.7em);
		white-space: nowrap;
		pointer-events: none;
	}
	.count :global(.count-badge) {
		height: auto;
		padding: 0;
		font-size: 0.8rem;
	}
	.asleep {
		color: var(--evil-text);
		font-size: 0.9rem;
	}
	.attack {
		color: var(--evil-text);
		font-size: 0.9rem;
	}
	.empty-seat {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.text {
		font-family: var(--font-ability);
		font-size: 0.9rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	/*
	 * The character's row across the top, clear of ⋯ and X, its ring where the step's icon
	 * was: as tall as a tap target, so the text below starts where it did.
	 */
	.row {
		position: absolute;
		top: var(--space-1);
		left: var(--space-1);
		right: calc(2 * var(--tap-target));
		z-index: var(--z-above);
		--character-ring: var(--tap-target);
	}
	.again {
		font-size: 0.75em;
	}
	/*
	 * The text scrolls below the row, never behind it (Trevor, 2026-11-08: "can read text
	 * behind this"): the space is on the button, outside the scrolling body.
	 */
	.step {
		padding-top: calc(var(--tap-target) + var(--space-2));
	}
</style>
