<script lang="ts">
	import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
	import { quietLeft } from '#lib/core/rules/day/quiet-start.ts';
	import type { QuietStart } from '#lib/core/data/parts/quiet-start.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import DayTimer from './DayTimer.svelte';
	import { liveDayTimer } from './day-timer.svelte.ts';
	import type { WatchedTimer } from './watched-timer.svelte.ts';
	import { hold } from '#lib/ui/hold.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import VibrateToggle from '#lib/features/sound/VibrateToggle.svelte';
	import MomentSoundSelect from '#lib/features/sound/MomentSoundSelect.svelte';
	import { soundName } from '#lib/features/sound/sound-names.svelte.ts';
	import { canKeepAwake } from './timer-wake-lock.ts';
	import TimerLengthRow from './TimerLengthRow.svelte';
	import CallTownConfirm from '#lib/features/room/CallTownConfirm.svelte';

	/**
	 * The day timer (Trevor, 2026-10-17): 30 seconds per living player (a setting since
	 * 2026-10-19), started by hand,
	 * counting down or up (a setting). At the target the device vibrates, plays the chosen
	 * sound and the clock turns red, held still (no flashing: Trevor, 2026-11-15). `full` has
	 * every control (the day view); `compact` is the clock with Start/Pause, for the board.
	 * Tapping its clock opens the full timer and its settings over the board, without the day
	 * view (Trevor, 2026-10-17). Holding the clock
	 * resets it to the time per living player (Trevor, 2026-10-19).
	 *
	 * With `town`, Back to town is part of the timer (Trevor, 2026-11-01): its front, on the
	 * board and in the day alike (2026-11-02), in place of the full timer's sound button (the sound is in the Timer
	 * sheet, which tapping the clock opens, as on the board). It lights when the time is up and
	 * the clock reads Town once it is called.
	 */
	interface Props {
		/** Living players, for the starting length and Reset. */
		alive: number;
		variant?: 'full' | 'compact';
		/**
		 * The full timer inside its own Timer sheet, opened from the board's timer or the day's
		 * clock: the same timer as the day's, Back to town included (Trevor, 2026-11-03), but
		 * its clock switches the count mode, as the sheet is already open, and the sound is
		 * chosen beside it.
		 */
		inSheet?: boolean;
		/**
		 * A spectator's board (Trevor, 2026-10-19): the clock is shown but nothing on it can
		 * be pressed, held or opened.
		 */
		readOnly?: boolean;
		/** Shown instead of this device's timer: the Storyteller's, on a spectator's board. */
		shown?: WatchedTimer;
		/**
		 * A quiet start to each day in play (M15b, `quietStart`: the Buddhist's veterans), counted
		 * down on the timer's top edge from its time used, in place of the mode's name.
		 */
		quiet?: QuietStart;
		/**
		 * Back to town on the timer (plan U2). `can`: whenever the game isn't over and the board
		 * isn't a spectator's, whatever the timer shows (Trevor, 2026-11-02: "always available");
		 * otherwise drawn, disabled, so nothing moves. `called`: the rest of today is Town, which
		 * the clock then shows, as players' phones do.
		 */
		town?: { can: boolean; called: boolean };
		/**
		 * Asks before the timer starts, which starts it once answered (the board's while it is
		 * still night: "Start the day?", Trevor 2026-11-16).
		 */
		beforeStart?: (start: () => void) => void;
	}

	let {
		alive,
		variant = 'full',
		inSheet = false,
		readOnly = false,
		shown,
		quiet,
		town,
		beforeStart
	}: Props = $props();

	/** This device's timer, which every button works; `shown` only shows. */
	const live = liveDayTimer;
	const timer = $derived(shown ?? live);
	$effect(() => live.follow(alive));
	const quietMs = $derived(quiet ? quietLeft(quiet, timer.elapsed) : 0);
	const quietText = $derived(
		quiet && quietMs > 0
			? {
					shown: t(`day.quiet.${quiet.players}`, { clock: dayTimers.formatClock(quietMs) }),
					label: t(`day.quietLabel.${quiet.players}`, { clock: dayTimers.formatClock(quietMs) })
				}
			: undefined
	);

	let soundOpen = $state(false);
	let controlsOpen = $state(false);
	let townOpen = $state(false);
	/** The clock opens the Timer sheet: always on the board, and in the day with Back to town. */
	const opens = $derived(!inSheet && (variant === 'compact' || !!town));
	/** Town once it is called, until the timer is used again that day. */
	const clock = $derived(town?.called && !live.usedSinceTown ? t('day.town') : timer.clock);
	/** A stopwatch has no end, so no sound for it. */
	const soundOff = $derived(preferences.current.timerMode === 'up');
</script>

{#snippet keepAwake()}
	<!-- The screen stays on while the timer runs (Trevor, 2026-10-19), so it can be followed
	     on a phone that would otherwise lock. Off and disabled, with why, where unsupported. -->
	<SettingToggle
		label={t('day.timerKeepAwake')}
		description={canKeepAwake() ? undefined : t('day.timerKeepAwakeUnavailable')}
		checked={canKeepAwake() && preferences.current.timerKeepAwake}
		disabled={!canKeepAwake()}
		onChange={(on) => live.setKeepAwake(on)}
	/>
{/snippet}

{#snippet townButton()}
	{#if town}
		<!-- Lit once the day's time is up; it never calls by itself (Trevor, 2026-10-27). -->
		<IconButton
			icon="callTown"
			label={t('room.callTown')}
			data-call-town=""
			data-testid="timer-call-town"
			data-lit={town.can && timer.done ? '' : undefined}
			disabled={readOnly || !town.can}
			onclick={() => (townOpen = true)}
		/>
	{/if}
{/snippet}

<div
	class="timer"
	data-variant={variant}
	role="group"
	aria-label={quietText ? `${t('day.timer')}, ${quietText.label}` : t('day.timer')}
	data-testid="day-timer"
	data-running={timer.running ? '' : undefined}
	data-done={timer.done ? '' : undefined}
>
	<!-- At the front, on the board and in the day alike (Trevor, 2026-11-02). -->
	{@render townButton()}
	{#if variant === 'full'}
		<IconButton icon="minus" label={t('day.timerLess')} onclick={() => live.adjust(-1)} />
	{/if}
	{#if variant === 'full'}
		<!--
			The mode is named on the timer's top edge (Trevor, 2026-10-17: "small text that
			denotes timer or stopwatch", no extra space); tapping the clock switches it.
		-->
		<button
			type="button"
			class="mode"
			aria-label={opens
				? t('day.timerOpen', { clock })
				: timer.mode === 'down'
					? t('day.timerSwitchToUp')
					: t('day.timerSwitchToDown')}
			onclick={() =>
				opens
					? (controlsOpen = true)
					: preferences.update({ timerMode: timer.mode === 'down' ? 'up' : 'down' })}
			{@attach hold(() => live.reset(alive))}
		>
			{#if quietText}
				<span class="caption quiet" data-testid="timer-quiet" aria-hidden="true"
					>{quietText.shown}</span
				>
			{:else}
				<span class="caption" data-testid="timer-mode" aria-hidden="true"
					>{timer.mode === 'down' ? t('day.timerModeDown') : t('day.timerModeUp')}</span
				>
			{/if}
			<span class="clock" role="timer" aria-live={timer.done ? 'assertive' : 'off'}>{clock}</span>
		</button>
	{:else}
		<button
			type="button"
			class="open"
			aria-label={t('day.timerOpen', { clock })}
			disabled={readOnly}
			onclick={() => (controlsOpen = true)}
			{@attach hold(() => !readOnly && live.reset(alive))}
		>
			<!-- On the board's timer too, on its top edge, so it takes no height. -->
			{#if quietText}
				<span class="caption quiet" data-testid="timer-quiet" aria-hidden="true"
					>{quietText.shown}</span
				>
			{/if}
			<span class="clock" role="timer" aria-live={timer.done ? 'assertive' : 'off'}>{clock}</span>
		</button>
	{/if}
	{#if variant === 'full'}
		<IconButton icon="add" label={t('day.timerMore')} onclick={() => live.adjust(1)} />
	{/if}
	<IconButton
		icon={timer.running ? 'timerPause' : 'timerStart'}
		label={timer.running ? t('day.timerPause') : t('day.timerStart')}
		disabled={readOnly || (!timer.running && !timer.startable)}
		onclick={() =>
			!timer.running && beforeStart ? beforeStart(() => live.toggle()) : live.toggle()}
	/>
	{#if variant === 'full'}
		<IconButton
			icon="reset"
			label={t('day.timerReset')}
			disabled={live.untouched}
			onclick={() => live.reset(alive)}
		/>
		{#if !inSheet && !town}
			<IconButton
				icon="sound"
				label={t('day.timerSoundButton', {
					sound: soundName(preferences.current.momentSounds.timeUp)
				})}
				onclick={() => (soundOpen = true)}
			/>
		{/if}
	{/if}
</div>

{#if town}<CallTownConfirm bind:open={townOpen} />{/if}

<!-- The sheet's own timer opens no sheet of its own. -->
{#if !inSheet && variant === 'full' && !opens}
	<BottomSheet bind:open={soundOpen} title={t('day.timerSoundTitle')}>
		<div class="controls">
			<!-- Time is up's sound, as in Settings > Sound (Trevor, 2026-11-19); None is silent. -->
			<MomentSoundSelect moment="timeUp" disabled={soundOff} preview={false} />
			<VibrateToggle />
			{@render keepAwake()}
			<TimerLengthRow game />
		</div>
	</BottomSheet>
{:else if !inSheet}
	<!-- The timer's own controls and settings, over the board; nothing leads to Settings. -->
	<BottomSheet bind:open={controlsOpen} title={t('day.timer')}>
		<div class="controls" data-testid="timer-sheet">
			<DayTimer {alive} inSheet {quiet} {town} {readOnly} {beforeStart} />
			<MomentSoundSelect moment="timeUp" disabled={soundOff} preview={false} />
			<VibrateToggle />
			{@render keepAwake()}
			<TimerLengthRow game />
		</div>
	</BottomSheet>
{/if}

<style>
	.timer {
		position: relative;
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--dialog-background, var(--surface));
		/* Its own text colour, so the clock reads on its background inside any sheet. */
		color: var(--on-surface);
	}
	/* Fixed width in digits, so ticking never moves the buttons. */
	.clock {
		min-width: 4.5ch;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		text-align: center;
	}
	.open {
		align-self: stretch;
		min-width: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: var(--radius-full);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* The clock's button is only part of the timer, so the keyboard ring goes round the whole
	   timer and follows its pill shape, not round the clock alone (Trevor, 2026-10-18). */
	.open:focus-visible,
	.mode:focus-visible {
		outline: none;
	}
	.timer:has(> .open:focus-visible, > .mode:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	.controls {
		--timer-surround: var(--sheet-background);
		--timer-surround-muted: var(--on-surface-muted);
		display: grid;
		gap: var(--space-4);
		padding-top: var(--space-2);
	}
	/* On the board it looks like the toolbar's buttons: the same solid fill and edge, nothing
	   showing through (Trevor, 2026-10-23; GrimoireBoard.svelte gives them that fill). */
	.timer[data-variant='compact'] {
		border-color: var(--button-edge);
		background: var(--surface);
	}
	/* On the board the clock comes first, so it keeps clear of the rounded edge (Trevor). */
	.timer[data-variant='compact'] .clock {
		padding-inline-start: var(--space-3);
	}
	/* Back to town opens the timer, set off from the rest by a line, on the board and in the
	   day alike. */
	.timer :global([data-call-town]) {
		border-inline-end: 1px solid var(--button-edge);
		border-start-end-radius: 0;
		border-end-end-radius: 0;
	}
	/* Time's up: Back to town is the next step, in the accent colour (Trevor, 2026-11-01). */
	.timer :global([data-call-town][data-lit]) {
		background: var(--accent);
		color: var(--on-accent);
	}
	.timer[data-variant='full'] {
		container-type: inline-size;
		justify-content: space-between;
		width: 100%;
	}
	.timer > :global(*) {
		flex-shrink: 0;
	}
	.mode {
		flex: 1 1 0;
		min-width: 0;
		align-self: stretch;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* Shrinks on narrow phones with large text, so the five buttons and the clock always fit
	   (5ch of digits in what the buttons leave). */
	.timer[data-variant='full'] .clock {
		display: block;
		font-size: min(2.25rem, calc((100cqi - 5 * var(--tap-target)) * 0.35));
		line-height: 1.1;
	}
	/* Sits on the timer's top border, like a legend, so it takes no height. */
	.caption {
		position: absolute;
		top: 0;
		left: 50%;
		padding: 0 var(--space-2);
		/* Matches what is around the timer, so it reads as cut into the border. */
		background: var(--timer-surround, var(--dialog-background, var(--surface)));
		color: var(--timer-surround-muted, var(--on-surface-muted));
		font-size: 0.75rem;
		line-height: 1;
		white-space: nowrap;
		transform: translate(-50%, -50%);
	}
	/* The quiet start stands out from the mode's name: a rule in force for now. */
	.caption.quiet {
		color: var(--timer-surround-text, var(--on-surface));
		font-weight: 700;
		letter-spacing: normal;
		text-transform: none;
	}
	.timer[data-done] {
		border-color: var(--evil);
	}
	/* Time's up shows in red, held still: no flashing (Trevor, 2026-11-15: "annoying"). */
	.timer[data-done] .clock {
		color: var(--evil-text);
	}
</style>
